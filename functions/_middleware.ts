import { isLocalDevBypassAllowed, verifyAccessJwt } from './lib/access';
import { RateLimitBinding, enforceRateLimits, isAllowedOrigin } from './lib/security';

export interface Env {
  OPENROUTER_API_KEY: string;
  OPENROUTER_MODEL?: string;
  CF_ACCESS_AUD?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  ALLOW_UNAUTHENTICATED_DEV?: string;
  ALLOWED_ORIGINS?: string;
  APP_ORIGIN?: string;
  AI_DISABLED?: string;
  DAILY_CALLS_PER_USER?: string;
  DAILY_CALLS_GLOBAL?: string;
  HOURLY_CALLS_PER_USER?: string;
  RATE_LIMITER_USER_MIN?: RateLimitBinding;
  RATE_LIMITER_IP?: RateLimitBinding;
  BUDGET_DO?: DurableObjectNamespace;
  BUDGET_KV?: KVNamespace;
}

export type RequestData = {
  userEmail: string;
} & Record<string, unknown>;

const MAX_BODY_BYTES = 100 * 1024; // 100 KB

function isJsonContentType(header: string | null): boolean {
  if (!header) return false;
  const mediaType = header.split(';')[0]?.trim().toLowerCase();
  return mediaType === 'application/json';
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

  // A1: Cloudflare Access JWT verification (fail-closed)
  const devBypass = isLocalDevBypassAllowed(
    {
      teamDomain: env.CF_ACCESS_TEAM_DOMAIN,
      aud: env.CF_ACCESS_AUD,
      allowUnauthenticatedDev: env.ALLOW_UNAUTHENTICATED_DEV,
    },
    request.url
  );

  let userEmail = '';
  if (devBypass) {
    userEmail = 'dev@localhost';
  } else {
    if (!env.CF_ACCESS_AUD || !env.CF_ACCESS_TEAM_DOMAIN) {
      return Response.json({ error: 'Server misconfigured.' }, { status: 500 });
    }
    const jwt = request.headers.get('Cf-Access-Jwt-Assertion');
    if (!jwt) {
      return Response.json({ error: 'Authentication required.' }, { status: 401 });
    }
    try {
      const claims = await verifyAccessJwt(jwt, {
        teamDomain: env.CF_ACCESS_TEAM_DOMAIN,
        aud: env.CF_ACCESS_AUD,
      });
      userEmail = claims.email;
    } catch {
      return Response.json({ error: 'Authentication required.' }, { status: 401 });
    }
  }

  context.data.userEmail = userEmail;

  // A3: Kill switch
  if (env.AI_DISABLED === 'true') {
    return Response.json(
      { error: 'AI service is temporarily disabled by administrator.' },
      { status: 503 }
    );
  }

  // A2: Distributed rate limiting (per-user & per-IP)
  const clientIp =
    request.headers.get('CF-Connecting-IP') || (devBypass ? '127.0.0.1' : null);
  const rateCheck = await enforceRateLimits({
    userEmail,
    clientIp,
    userMinLimiter: env.RATE_LIMITER_USER_MIN,
    ipLimiter: env.RATE_LIMITER_IP,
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

  const response = await next();
  const elapsedMs = Date.now() - start;

  // Security: log ONLY method, path, status, userEmail, and timing. Never log bodies or responses.
  console.info(
    JSON.stringify({
      method: request.method,
      path: url.pathname,
      status: response.status,
      user: userEmail,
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
