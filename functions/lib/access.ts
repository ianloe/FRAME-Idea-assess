export interface AccessConfig {
  teamDomain?: string;
  aud?: string;
  allowUnauthenticatedDev?: string;
}

interface JwkKey {
  kid?: string;
  kty: string;
  alg?: string;
  use?: string;
  n?: string;
  e?: string;
}

interface JwksCacheEntry {
  keys: JwkKey[];
  expiresAt: number;
  fetchedAt: number;
}

const JWKS_TTL_MS = 60 * 60 * 1000; // 1 hour
const CLOCK_SKEW_SEC = 60;
const jwksCache = new Map<string, JwksCacheEntry>();

function base64UrlToUint8Array(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtPart<T>(part: string): T {
  const bytes = base64UrlToUint8Array(part);
  const json = new TextDecoder().decode(bytes);
  return JSON.parse(json) as T;
}

export function isLocalDevBypassAllowed(config: AccessConfig, requestUrl: string): boolean {
  if (config.allowUnauthenticatedDev !== 'true') return false;
  try {
    const hostname = new URL(requestUrl).hostname.toLowerCase();
    return hostname === 'localhost' || hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

async function fetchJwks(teamDomain: string, forceRefresh = false): Promise<JwkKey[]> {
  const now = Date.now();
  const cached = jwksCache.get(teamDomain);
  if (!forceRefresh && cached && cached.expiresAt > now) {
    return cached.keys;
  }

  const certsUrl = `https://${teamDomain}/cdn-cgi/access/certs`;
  const res = await fetch(certsUrl, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Access certs (HTTP ${res.status}).`);
  }

  const body = (await res.json()) as { keys?: JwkKey[] };
  if (!Array.isArray(body.keys) || body.keys.length === 0) {
    throw new Error('Access certs endpoint returned no keys.');
  }

  jwksCache.set(teamDomain, {
    keys: body.keys,
    expiresAt: now + JWKS_TTL_MS,
    fetchedAt: now,
  });
  return body.keys;
}

export interface VerifiedAccessClaims {
  email: string;
  sub: string;
}

export async function verifyAccessJwt(
  token: string,
  config: { teamDomain: string; aud: string },
  fetchKeys: (teamDomain: string, force?: boolean) => Promise<JwkKey[]> = fetchJwks
): Promise<VerifiedAccessClaims> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeJwtPart<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported JWT algorithm or missing kid.');
  }

  let keys = await fetchKeys(config.teamDomain, false);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await fetchKeys(config.teamDomain, true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk || jwk.kty !== 'RSA' || !jwk.n || !jwk.e) {
    throw new Error('Signing key not found.');
  }

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    jwk as JsonWebKey,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signature = base64UrlToUint8Array(signatureB64);
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    signature as unknown as BufferSource,
    signingInput
  );
  if (!valid) {
    throw new Error('Invalid JWT signature.');
  }

  const payload = decodeJwtPart<{
    aud?: string | string[];
    iss?: string;
    exp?: number;
    nbf?: number;
    email?: string;
    sub?: string;
  }>(payloadB64);

  const expectedIss = `https://${config.teamDomain}`;
  if (payload.iss !== expectedIss) {
    throw new Error('Invalid JWT issuer.');
  }

  const audList = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audList.includes(config.aud)) {
    throw new Error('Invalid JWT audience.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp + CLOCK_SKEW_SEC < nowSec) {
    throw new Error('JWT has expired.');
  }
  if (typeof payload.nbf === 'number' && payload.nbf - CLOCK_SKEW_SEC > nowSec) {
    throw new Error('JWT is not yet valid.');
  }

  const email = (payload.email || payload.sub || '').trim().toLowerCase();
  if (!email) {
    throw new Error('JWT missing user identity.');
  }

  return {
    email,
    sub: payload.sub || email,
  };
}
