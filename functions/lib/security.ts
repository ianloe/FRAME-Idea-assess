export interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/**
 * KV-backed per-window rate limiter for Cloudflare Pages Functions
 * (Pages wrangler.toml does not support [[ratelimits]] bindings).
 */
export function createKvRateLimiter(
  kv: Pick<KVNamespace, 'get' | 'put'>,
  maxRequests: number,
  windowSec: number = 60
): RateLimitBinding {
  return {
    async limit({ key }: { key: string }): Promise<{ success: boolean }> {
      const bucket = Math.floor(Date.now() / (windowSec * 1000));
      const kvKey = `rl:${windowSec}:${bucket}:${key}`;
      const raw = await kv.get(kvKey);
      const count = raw ? Number(raw) || 0 : 0;
      if (count >= maxRequests) {
        return { success: false };
      }
      await kv.put(kvKey, String(count + 1), { expirationTtl: Math.max(60, windowSec * 2) });
      return { success: true };
    },
  };
}

export function parseAllowedOrigins(allowedOriginsEnv?: string): string[] {
  if (!allowedOriginsEnv) return [];
  return allowedOriginsEnv
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

export function isAllowedOrigin(request: Request, allowedOriginsEnv?: string): boolean {
  const siteOrigin = new URL(request.url).origin;
  const configured = parseAllowedOrigins(allowedOriginsEnv);
  const allowedSet = new Set(configured.length > 0 ? configured : [siteOrigin]);
  allowedSet.add(siteOrigin);

  const origin = request.headers.get('Origin');
  if (origin) {
    return allowedSet.has(origin);
  }

  const secFetchSite = request.headers.get('Sec-Fetch-Site');
  return secFetchSite === 'same-origin';
}

export interface RateLimitCheckInput {
  rateLimitKey?: string;
  clientIp?: string | null;
  userMinLimiter?: RateLimitBinding;
  ipLimiter?: RateLimitBinding;
  isLocalDev?: boolean;
}

export async function enforceRateLimits({
  rateLimitKey,
  clientIp,
  userMinLimiter,
  ipLimiter,
  isLocalDev = false,
}: RateLimitCheckInput): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!rateLimitKey) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }
  if (!clientIp) {
    return { ok: false, status: 400, error: 'Missing client IP header.' };
  }

  if (!isLocalDev && (!userMinLimiter || !ipLimiter)) {
    return {
      ok: false,
      status: 503,
      error: 'Rate limiter not configured.',
    };
  }

  try {
    if (userMinLimiter) {
      const userRes = await userMinLimiter.limit({ key: rateLimitKey });
      if (!userRes.success) {
        return {
          ok: false,
          status: 429,
          error: 'Rate limit exceeded (max 10 AI calls per minute). Please wait 60 seconds.',
        };
      }
    }

    if (ipLimiter) {
      const ipRes = await ipLimiter.limit({ key: `ip:${clientIp}` });
      if (!ipRes.success) {
        return {
          ok: false,
          status: 429,
          error: 'IP rate limit exceeded. Please wait 60 seconds and try again.',
        };
      }
    }
  } catch {
    return {
      ok: false,
      status: 503,
      error: 'Rate limiter unavailable.',
    };
  }

  return { ok: true };
}
