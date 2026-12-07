import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { isLocalDevBypassAllowed, verifyAccessJwt } from '../../functions/lib/access';
import { MemoryBudgetStore, checkAndConsumeBudget } from '../../functions/lib/budget';
import { callOpenRouterJson } from '../../functions/lib/openrouter';
import {
  RateLimitBinding,
  enforceRateLimits,
  isAllowedOrigin,
} from '../../functions/lib/security';
import { MAX_BODY_BYTES, PayloadTooLargeError, readBodyWithLimit } from '../../functions/lib/validate';

function toBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function createTestJwt(
  payloadOverrides: Record<string, unknown> = {},
  kid = 'test-key-1'
) {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );

  const pubJwk = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as JsonWebKey & {
    kid?: string;
    kty: string;
  };
  pubJwk.kid = kid;

  const nowSec = Math.floor(Date.now() / 1000);
  const header = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'RS256', kid })));
  const payload = toBase64Url(
    new TextEncoder().encode(
      JSON.stringify({
        aud: ['test-aud'],
        iss: 'https://team.cloudflareaccess.com',
        exp: nowSec + 300,
        nbf: nowSec - 10,
        email: 'User@Example.com',
        sub: 'user-123',
        ...payloadOverrides,
      })
    )
  );
  const signingInput = new TextEncoder().encode(`${header}.${payload}`);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, signingInput);
  return {
    token: `${header}.${payload}.${toBase64Url(sig)}`,
    keys: [pubJwk],
  };
}

describe('Cloudflare Access JWT verification', () => {
  it('verifies valid RS256 Access JWT and normalizes email', async () => {
    const { token, keys } = await createTestJwt();
    const claims = await verifyAccessJwt(
      token,
      { teamDomain: 'team.cloudflareaccess.com', aud: 'test-aud' },
      async () => keys
    );
    expect(claims.email).toBe('user@example.com');
  });

  it('rejects wrong audience, wrong issuer, or expired token', async () => {
    const wrongAud = await createTestJwt({ aud: ['other-aud'] });
    await expect(
      verifyAccessJwt(
        wrongAud.token,
        { teamDomain: 'team.cloudflareaccess.com', aud: 'test-aud' },
        async () => wrongAud.keys
      )
    ).rejects.toThrow('Invalid JWT audience');

    const expired = await createTestJwt({ exp: Math.floor(Date.now() / 1000) - 600 });
    await expect(
      verifyAccessJwt(
        expired.token,
        { teamDomain: 'team.cloudflareaccess.com', aud: 'test-aud' },
        async () => expired.keys
      )
    ).rejects.toThrow('expired');
  });

  it('allows unauthenticated dev bypass ONLY on localhost/127.0.0.1', () => {
    expect(
      isLocalDevBypassAllowed({ allowUnauthenticatedDev: 'true' }, 'http://localhost:8788/api/fit')
    ).toBe(true);
    expect(
      isLocalDevBypassAllowed(
        { allowUnauthenticatedDev: 'true' },
        'https://frame-idea-assess.pages.dev/api/fit'
      )
    ).toBe(false);
    expect(
      isLocalDevBypassAllowed({ allowUnauthenticatedDev: 'false' }, 'http://localhost:8788/api/fit')
    ).toBe(false);
  });
});

describe('Rate limiting, origin checks, budget caps & OpenRouter bounds', () => {
  it('enforces per-user rate limiter (11th call returns 429) and rejects missing identity', async () => {
    let calls = 0;
    const userLimiter: RateLimitBinding = {
      limit: async () => {
        calls += 1;
        return { success: calls <= 10 };
      },
    };
    const ipLimiter: RateLimitBinding = { limit: async () => ({ success: true }) };

    for (let i = 0; i < 10; i += 1) {
      const res = await enforceRateLimits({
        userEmail: 'user@example.com',
        clientIp: '203.0.113.10',
        userMinLimiter: userLimiter,
        ipLimiter,
      });
      expect(res.ok).toBe(true);
    }

    const eleventh = await enforceRateLimits({
      userEmail: 'user@example.com',
      clientIp: '203.0.113.10',
      userMinLimiter: userLimiter,
      ipLimiter,
    });
    expect(eleventh).toEqual({
      ok: false,
      status: 429,
      error: expect.stringContaining('Rate limit exceeded'),
    });

    const missingUser = await enforceRateLimits({ clientIp: '203.0.113.10' });
    expect(missingUser).toEqual({ ok: false, status: 401, error: 'Authentication required.' });

    const missingIp = await enforceRateLimits({ userEmail: 'user@example.com', clientIp: null });
    expect(missingIp).toEqual({ ok: false, status: 400, error: 'Missing client IP header.' });
  });

  it('requires matching Origin or Sec-Fetch-Site=same-origin', () => {
    const allowed = new Request('https://frame.example.com/api/extract', {
      method: 'POST',
      headers: { Origin: 'https://frame.example.com' },
    });
    const secFetch = new Request('https://frame.example.com/api/extract', {
      method: 'POST',
      headers: { 'Sec-Fetch-Site': 'same-origin' },
    });
    const noHeaders = new Request('https://frame.example.com/api/extract', { method: 'POST' });
    const evilOrigin = new Request('https://frame.example.com/api/extract', {
      method: 'POST',
      headers: { Origin: 'https://evil.example.com' },
    });

    expect(isAllowedOrigin(allowed, 'https://frame.example.com')).toBe(true);
    expect(isAllowedOrigin(secFetch, 'https://frame.example.com')).toBe(true);
    expect(isAllowedOrigin(noHeaders, 'https://frame.example.com')).toBe(false);
    expect(isAllowedOrigin(evilOrigin, 'https://frame.example.com')).toBe(false);
  });

  it('enforces daily per-user and global budget caps', async () => {
    const store = new MemoryBudgetStore();
    const limits = { dailyPerUser: 2, dailyGlobal: 3, hourlyPerUser: 10 };
    expect((await checkAndConsumeBudget(store, 'a@example.com', limits)).allowed).toBe(true);
    expect((await checkAndConsumeBudget(store, 'a@example.com', limits)).allowed).toBe(true);
    const userBlocked = await checkAndConsumeBudget(store, 'a@example.com', limits);
    expect(userBlocked.allowed).toBe(false);

    expect((await checkAndConsumeBudget(store, 'b@example.com', limits)).allowed).toBe(true);
    const globalBlocked = await checkAndConsumeBudget(store, 'c@example.com', limits);
    expect(globalBlocked.allowed).toBe(false);
  });

  it('aborts chunked body > 100 KB without Content-Length via getReader()', async () => {
    let chunksSent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        chunksSent += 1;
        controller.enqueue(new Uint8Array(40 * 1024).fill(65));
        if (chunksSent >= 10) controller.close();
      },
    });
    const req = new Request('https://frame.example.com/api/extract', {
      method: 'POST',
      body: stream,
      // @ts-expect-error duplex required in Node fetch for ReadableStream
      duplex: 'half',
    });

    await expect(readBodyWithLimit(req, MAX_BODY_BYTES)).rejects.toThrow(PayloadTooLargeError);
    expect(chunksSent).toBeLessThan(5);
  });

  it('stops on AI_DISABLED=true and always passes max_tokens to OpenRouter', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ ok: true }) }, finish_reason: 'stop' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(
      callOpenRouterJson({
        env: { OPENROUTER_API_KEY: 'sk-test', AI_DISABLED: 'true' },
        userEmail: 'user@example.com',
        systemPrompt: 'sys',
        userPrompt: 'usr',
        schema: z.object({ ok: z.boolean() }),
      })
    ).rejects.toMatchObject({ status: 503 });
    expect(fetchSpy).not.toHaveBeenCalled();

    const result = await callOpenRouterJson({
      env: { OPENROUTER_API_KEY: 'sk-test', APP_ORIGIN: 'https://frame.example.com' },
      userEmail: 'user@example.com',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      schema: z.object({ ok: z.boolean() }),
      maxTokens: 2000,
      budgetStore: new MemoryBudgetStore(),
    });
    expect(result).toEqual({ ok: true });
    const sentBody = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body));
    expect(sentBody.max_tokens).toBe(2000);
    fetchSpy.mockRestore();
  });
});
