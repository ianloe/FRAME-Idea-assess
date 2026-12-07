const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;

export interface RateEntry {
  count: number;
  resetAt: number;
}

export function isAllowedOrigin(request: Request): boolean {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  const requestOrigin = new URL(request.url).origin;
  return origin === requestOrigin;
}

export function checkRateLimit(
  ipRateMap: Map<string, RateEntry>,
  ip: string,
  now: number = Date.now()
): { allowed: boolean; retryAfterSec: number } {
  const current = ipRateMap.get(ip);

  if (!current || current.resetAt <= now) {
    ipRateMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    if (ipRateMap.size > 1000) {
      for (const [key, entry] of ipRateMap.entries()) {
        if (entry.resetAt <= now) ipRateMap.delete(key);
      }
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  if (current.count >= RATE_LIMIT_MAX_REQUESTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  current.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}
