import { describe, expect, it } from 'vitest';
import { RateEntry, checkRateLimit, isAllowedOrigin } from '../../functions/lib/security';

describe('API security & rate limiting', () => {
  it('enforces 30 requests per minute per IP and returns retryAfterSec', () => {
    const map = new Map<string, RateEntry>();
    const now = 1_000_000;
    for (let i = 0; i < 30; i += 1) {
      expect(checkRateLimit(map, '203.0.113.10', now).allowed).toBe(true);
    }
    const blocked = checkRateLimit(map, '203.0.113.10', now + 1000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);

    // Resets after window
    expect(checkRateLimit(map, '203.0.113.10', now + 61_000).allowed).toBe(true);
  });

  it('allows same-origin requests and rejects cross-origin requests', () => {
    const sameOrigin = new Request('https://frame.example.com/api/extract', {
      headers: { Origin: 'https://frame.example.com' },
    });
    const crossOrigin = new Request('https://frame.example.com/api/extract', {
      headers: { Origin: 'https://evil.example.com' },
    });
    expect(isAllowedOrigin(sameOrigin)).toBe(true);
    expect(isAllowedOrigin(crossOrigin)).toBe(false);
  });
});
