import {
  AccessConfigError,
  isLocalDevBypassAllowed,
  verifyAccessJwt,
} from './lib/access';
import {
  RateLimitBinding,
  createKvRateLimiter,
  enforceRateLimits,
  isAllowedOrigin,
} from './lib/security';

export interface Env {
  OPENROUTER_API_KEY: string;
  OPENROUTER_MODEL?: string;
  CF_ACCESS_AUD?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_PAGES?: string;
  ALLOW_UNAUTHENTICATED_DEV?: string;
  ALLOWED_ORIGINS?: string;
  APP_ORIGIN?: string;
  AI_DISABLED?: string;
  LOG_SALT?: string;
  DAILY_CALLS_PER_USER?: string;
  DAILY_CALLS_GLOBAL?: string;
  HOURLY_CALLS_PER_USER?: string;
  RATE_LIMITER_USER_MIN?: RateLimitBinding;
  RATE_LIMITER_IP?: RateLimitBinding;
  BUDGET_DO?: DurableObjectNamespace;
  BUDGET_KV?: KVNamespace;
}

export type RequestData = {
  rateLimitKey: string;
  isLocalDev: boolean;
} & Record<string, unknown>;

const MAX_BODY_BYTES = 100 * 1024; // 100 KB

function isJsonContentType(header: string | null): boolean {
  if (!header) return false;
  const mediaType = header.split(';')[0]?.trim().toLowerCase();
  return mediaType === 'application/json';
}

export async function hashIdentifier(identifier: string, salt: string): Promise<string> {
  const input = new TextEncoder().encode(`${salt}:${identifier}`);
  const digest = await crypto.subtle.digest('SHA-256', input);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return hex.slice(0, 12);
}

export const onRequest: PagesFunction<Env, string, RequestData> = async (context) => {
  const { request, env, next } = context;
  const start = Date.now();
  const url = new URL(request.url);

  if (!url.pathname.startsWith('/api/')) {
    return next();
  }

  if (request.method === 'OPTIONS') {
    if (!isAllowedOrigin(request, env.ALLOWED_ORIGINS)) {
      return Response.json({ error: 'Cross-origin requests are not permitted.' }, { status: 403 });
    }
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': request.headers.get('Origin') || url.origin,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Cf-Access-Jwt-Assertion',
        Vary: 'Origin',
      },
    });
  }

  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed. Use POST.' }, { status: 405 });
  }

  if (!isAllowedOrigin(request, env.ALLOWED_ORIGINS)) {
    return Response.json({ error: 'Cross-origin requests are not permitted.' }, { status: 403 });
  }

  if (!isJsonContentType(request.headers.get('Content-Type'))) {
    return Response.json(
      { error: 'Unsupported Media Type. Content-Type must be application/json.' },
      { status: 415 }
    );
  }

  const contentLength = request.headers.get('Content-Length');
  if (contentLength && Number(contentLength) > MAX_BODY_BYTES) {
    return Response.json(
      { error: 'Payload too large. Maximum request size is 100 KB.' },
      { status: 413 }
    );
  }

  const devBypass = isLocalDevBypassAllowed(
    {
      teamDomain: env.CF_ACCESS_TEAM_DOMAIN,
      aud: env.CF_ACCESS_AUD,
      allowUnauthenticatedDev: env.ALLOW_UNAUTHENTICATED_DEV,
      cfPages: env.CF_PAGES,
    },
    request
  );

  let rateLimitKey = '';
  let subjectLabel = '';

  if (devBypass) {
    rateLimitKey = 'user:dev@localhost';
    subjectLabel = 'dev@localhost';
  } else {
    const jwt = request.headers.get('Cf-Access-Jwt-Assertion');
    try {
      if (!env.CF_ACCESS_AUD || !env.CF_ACCESS_TEAM_DOMAIN) {
        throw new AccessConfigError('CF_ACCESS_AUD or CF_ACCESS_TEAM_DOMAIN not set.');
      }
      if (!jwt) {
        return Response.json({ error: 'Authentication required.' }, { status: 401 });
      }
      const claims = await verifyAccessJwt(jwt, {
        teamDomain: env.CF_ACCESS_TEAM_DOMAIN,
        aud: env.CF_ACCESS_AUD,
      });
      rateLimitKey = claims.rateLimitKey;
      subjectLabel = claims.subjectLabel;
    } catch (err) {
      if (err instanceof AccessConfigError) {
        return Response.json({ error: 'Server misconfigured.' }, { status: 500 });
      }
      return Response.json({ error: 'Authentication required.' }, { status: 401 });
    }
  }

  context.data.rateLimitKey = rateLimitKey;
  context.data.isLocalDev = devBypass;

  if (env.AI_DISABLED === 'true') {
    return Response.json(
      { error: 'AI service is temporarily disabled by administrator.' },
      { status: 503 }
    );
  }

  const clientIp =
    request.headers.get('CF-Connecting-IP') || (devBypass ? '127.0.0.1' : null);
  const userMinLimiter =
    env.RATE_LIMITER_USER_MIN ?? (env.BUDGET_KV ? createKvRateLimiter(env.BUDGET_KV, 10, 60) : undefined);
  const ipLimiter =
    env.RATE_LIMITER_IP ?? (env.BUDGET_KV ? createKvRateLimiter(env.BUDGET_KV, 60, 60) : undefined);

  const rateCheck = await enforceRateLimits({
    rateLimitKey,
    clientIp,
    userMinLimiter,
    ipLimiter,
    isLocalDev: devBypass,
  });
  if (!rateCheck.ok) {
    return Response.json(
      { error: rateCheck.error },
      {
        status: rateCheck.status,
        headers: rateCheck.status === 429 ? { 'Retry-After': '60' } : undefined,
      }
    );
  }

  let response: Response;
  try {
    response = await next();
  } catch {
    return Response.json(
      { error: 'Unexpected server error processing request.' },
      { status: 500 }
    );
  }
  const elapsedMs = Date.now() - start;
  const userHash = await hashIdentifier(subjectLabel, env.LOG_SALT || 'frame-default-salt');

  // Security: log ONLY method, path, status, salted 12-char userHash, and timing.
  console.info(
    JSON.stringify({
      method: request.method,
      path: url.pathname,
      status: response.status,
      userHash,
      ms: elapsedMs,
    })
  );

  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', request.headers.get('Origin') || url.origin);
  headers.set('Vary', 'Origin');
  headers.set('Cache-Control', 'no-store');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};
