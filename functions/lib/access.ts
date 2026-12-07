export interface AccessConfig {
  teamDomain?: string;
  aud?: string;
  allowUnauthenticatedDev?: string;
  cfPages?: string;
}

export class AccessConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AccessConfigError';
  }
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
  lastRefetchAt: number;
}

const JWKS_TTL_MS = 60 * 60 * 1000; // 1 hour
const REFETCH_COOLDOWN_MS = 60 * 1000; // 60 seconds throttle on unknown kid
const CLOCK_SKEW_SEC = 60;
const TEAM_DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]+)*\.cloudflareaccess\.com$/i;

const jwksCache = new Map<string, JwksCacheEntry>();
const inFlightFetch = new Map<string, Promise<JwkKey[]>>();

export function validateAccessConfig(config: {
  teamDomain?: string;
  aud?: string;
}): { teamDomain: string; aud: string } {
  const aud = (config.aud ?? '').trim();
  const teamDomain = (config.teamDomain ?? '').trim().toLowerCase();

  if (!aud) {
    throw new AccessConfigError('CF_ACCESS_AUD is missing or empty.');
  }
  if (!teamDomain || !TEAM_DOMAIN_RE.test(teamDomain)) {
    throw new AccessConfigError(
      'CF_ACCESS_TEAM_DOMAIN must be a bare hostname ending in .cloudflareaccess.com.'
    );
  }

  return { teamDomain, aud };
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const padded =
    input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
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

/**
 * Local dev bypass is refused whenever CF_PAGES is set, Cf-Connecting-Ip header
 * is present, or the request host is not localhost / 127.0.0.1.
 */
export function isLocalDevBypassAllowed(config: AccessConfig, request: Request): boolean {
  if (config.allowUnauthenticatedDev !== 'true') return false;
  if (config.cfPages) return false;
  if (request.headers.get('Cf-Connecting-Ip')) return false;
  try {
    const hostname = new URL(request.url).hostname.toLowerCase();
    return hostname === 'localhost' || hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

async function fetchJwksFromNetwork(teamDomain: string): Promise<JwkKey[]> {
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

  return body.keys;
}

async function getJwks(
  teamDomain: string,
  forceRefresh: boolean,
  fetcher: (td: string) => Promise<JwkKey[]> = fetchJwksFromNetwork
): Promise<JwkKey[]> {
  const now = Date.now();
  const cached = jwksCache.get(teamDomain);

  if (!forceRefresh && cached && cached.expiresAt > now) {
    return cached.keys;
  }

  if (forceRefresh && cached && now - cached.lastRefetchAt < REFETCH_COOLDOWN_MS) {
    return cached.keys;
  }

  let pending = inFlightFetch.get(teamDomain);
  if (!pending) {
    pending = fetcher(teamDomain)
      .then((keys) => {
        const fetchedAt = Date.now();
        jwksCache.set(teamDomain, {
          keys,
          expiresAt: fetchedAt + JWKS_TTL_MS,
          lastRefetchAt: fetchedAt,
        });
        return keys;
      })
      .finally(() => {
        inFlightFetch.delete(teamDomain);
      });
    inFlightFetch.set(teamDomain, pending);
  }
  return pending;
}

export function clearAccessJwksCacheForTests(): void {
  jwksCache.clear();
  inFlightFetch.clear();
}

export interface VerifiedAccessClaims {
  email?: string;
  serviceTokenId?: string;
  rateLimitKey: string;
  subjectLabel: string;
}

export async function verifyAccessJwt(
  token: string,
  rawConfig: { teamDomain?: string; aud?: string },
  fetcher?: (teamDomain: string) => Promise<JwkKey[]>
): Promise<VerifiedAccessClaims> {
  const config = validateAccessConfig(rawConfig);
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeJwtPart<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported JWT algorithm or missing kid.');
  }

  const fetchImpl = fetcher ?? fetchJwksFromNetwork;
  let keys = await getJwks(config.teamDomain, false, fetchImpl);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await getJwks(config.teamDomain, true, fetchImpl);
    jwk = keys.find((k) => k.kid === header.kid);
  }

  if (!jwk || jwk.kty !== 'RSA' || !jwk.n || !jwk.e) {
    throw new Error('Signing key not found.');
  }
  if (jwk.use !== undefined && jwk.use !== 'sig') {
    throw new Error('Signing key has invalid use.');
  }
  if (jwk.alg !== undefined && jwk.alg !== 'RS256') {
    throw new Error('Signing key has invalid alg.');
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
    common_name?: string;
    sub?: string;
  }>(payloadB64);

  const expectedIss = `https://${config.teamDomain}`;
  if (payload.iss !== expectedIss) {
    throw new Error('Invalid JWT issuer.');
  }

  if (payload.aud === undefined || payload.aud === null) {
    throw new Error('JWT missing aud claim.');
  }
  const audList = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audList.some((a) => typeof a === 'string' && a === config.aud)) {
    throw new Error('Invalid JWT audience.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp + CLOCK_SKEW_SEC < nowSec) {
    throw new Error('JWT has expired.');
  }
  if (typeof payload.nbf === 'number' && payload.nbf - CLOCK_SKEW_SEC > nowSec) {
    throw new Error('JWT is not yet valid.');
  }

  if (typeof payload.email === 'string' && payload.email.trim().length > 0) {
    const email = payload.email.trim().toLowerCase();
    return {
      email,
      rateLimitKey: `user:${email}`,
      subjectLabel: email,
    };
  }

  if (typeof payload.common_name === 'string' && payload.common_name.trim().length > 0) {
    const svc = payload.common_name.trim().toLowerCase();
    return {
      serviceTokenId: svc,
      rateLimitKey: `svc:${svc}`,
      subjectLabel: `svc:${svc}`,
    };
  }

  throw new Error('JWT missing email claim.');
}
