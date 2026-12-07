import { RateEntry, checkRateLimit, isAllowedOrigin } from './lib/security';

export interface Env {
  OPENROUTER_API_KEY: string;
  OPENROUTER_MODEL?: string;
}

const MAX_BODY_BYTES = 100 * 1024; // 100 KB cap per API call
const ipRateMap = new Map<string, RateEntry>();

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, next } = context;
  const start = Date.now();
  const url = new URL(request.url);

  if (!url.pathname.startsWith('/api/')) {
    return next();
  }

  if (!isAllowedOrigin(request)) {
    return Response.json(
      { error: 'Cross-origin requests are not permitted.' },
      { status: 403 }
    );
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': url.origin,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        Vary: 'Origin',
      },
    });
  }

  const contentLength = request.headers.get('Content-Length');
  if (contentLength && Number(contentLength) > MAX_BODY_BYTES) {
    return Response.json(
      { error: 'Payload too large. Maximum request size is 100 KB.' },
      { status: 413 }
    );
  }

  const clientIp = request.headers.get('CF-Connecting-IP') ?? 'local';
  const rate = checkRateLimit(ipRateMap, clientIp);
  if (!rate.allowed) {
    return Response.json(
      {
        error: `Rate limit exceeded. Please wait ${rate.retryAfterSec} seconds and try again.`,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rate.retryAfterSec) },
      }
    );
  }

  const response = await next();
  const elapsedMs = Date.now() - start;

  // Security: log ONLY method, path, status, and timing. Never log request bodies or model responses.
  console.info(
    JSON.stringify({
      method: request.method,
      path: url.pathname,
      status: response.status,
      ms: elapsedMs,
    })
  );

  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', url.origin);
  headers.set('Vary', 'Origin');
  headers.set('Cache-Control', 'no-store');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};
