import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { hashIdentifier } from '../../functions/_middleware';
import {
  AccessConfigError,
  clearAccessJwksCacheForTests,
  isLocalDevBypassAllowed,
  verifyAccessJwt,
} from '../../functions/lib/access';
import { MemoryBudgetStore, checkAndConsumeBudget } from '../../functions/lib/budget';
import { callOpenRouterJson, resolveBudgetStore } from '../../functions/lib/openrouter';
import {
  RateLimitBinding,
  createKvRateLimiter,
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
  headerOverrides: Record<string, unknown> = {},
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
    use?: string;
    alg?: string;
  };
  pubJwk.kid = kid;
  pubJwk.use = 'sig';
  pubJwk.alg = 'RS256';

  const nowSec = Math.floor(Date.now() / 1000);
  const header = toBase64Url(
    new TextEncoder().encode(JSON.stringify({ alg: 'RS256', kid, ...headerOverrides }))
  );
  const payloadObj: Record<string, unknown> = {
    aud: ['test-aud'],
    iss: 'https://team.cloudflareaccess.com',
    exp: nowSec + 300,
    nbf: nowSec - 10,
    email: 'User@Example.com',
    sub: 'user-123',
    ...payloadOverrides,
  };
  const payload = toBase64Url(new TextEncoder().encode(JSON.stringify(payloadObj)));
  const signingInput = new TextEncoder().encode(`${header}.${payload}`);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, signingInput);
  return {
    token: `${header}.${payload}.${toBase64Url(sig)}`,
    keys: [pubJwk],
  };
}

describe('Cloudflare Access JWT verification (Group 2)', () => {
  beforeEach(() => {
    clearAccessJwksCacheForTests();
  });

  it('verifies valid RS256 Access JWT and normalizes email', async () => {
    const { token, keys } = await createTestJwt();
    const claims = await verifyAccessJwt(
      token,
      { teamDomain: 'team.cloudflareaccess.com', aud: 'test-aud' },
      async () => keys
    );
    expect(claims.email).toBe('user@example.com');
    expect(claims.rateLimitKey).toBe('user:user@example.com');
  });

  it('rejects invalid config (empty aud or non-cloudflareaccess.com teamDomain)', async () => {
    const { token, keys } = await createTestJwt();
    await expect(
      verifyAccessJwt(token, { teamDomain: 'team.cloudflareaccess.com', aud: '' }, async () => keys)
    ).rejects.toThrow(AccessConfigError);
    await expect(
      verifyAccessJwt(
        token,
        { teamDomain: 'https://team.cloudflareaccess.com', aud: 'test-aud' },
        async () => keys
      )
    ).rejects.toThrow(AccessConfigError);
  });

  it('rejects missing aud, wrong aud, wrong iss, expired, alg:none, HS256, and missing email', async () => {
    const missingAud = await createTestJwt({ aud: undefined });
    await expect(
      verifyAccessJwt(
        missingAud.token,
        { teamDomain: 'team.cloudflareaccess.com', aud: 'test-aud' },
        async () => missingAud.keys
      )
    ).rejects.toThrow('missing aud');

    clearAccessJwksCacheForTests();
    const wrongAud = await createTestJwt({ aud: ['other-aud'] }, {}, 'kid-wrong-aud');
    await expect(
      verifyAccessJwt(
        wrongAud.token,
        { teamDomain: 'team.cloudflareaccess.com', aud: 'test-aud' },
        async () => wrongAud.keys
      )
    ).rejects.toThrow('Invalid JWT audience');

    clearAccessJwksCacheForTests();
    const wrongIss = await createTestJwt({ iss: 'https://evil.cloudflareaccess.com' }, {}, 'kid-wrong-iss');
    await expect(
      verifyAccessJwt(
        wrongIss.token,
        { teamDomain: 'team.cloudflareaccess.com', aud: 'test-aud' },
        async () => wrongIss.keys
      )
    ).rejects.toThrow('Invalid JWT issuer');

    clearAccessJwksCacheForTests();
    const expired = await createTestJwt({ exp: Math.floor(Date.now() / 1000) - 600 }, {}, 'kid-expired');
    await expect(
      verifyAccessJwt(
        expired.token,
        { teamDomain: 'team.cloudflareaccess.com', aud: 'test-aud' },
        async () => expired.keys
      )
    ).rejects.toThrow('expired');

    clearAccessJwksCacheForTests();
    const algNone = await createTestJwt({}, { alg: 'none' }, 'kid-none');
    await expect(
      verifyAccessJwt(
        algNone.token,
        { teamDomain: 'team.cloudflareaccess.com', aud: 'test-aud' },
        async () => algNone.keys
      )
    ).rejects.toThrow('Unsupported JWT algorithm');

    clearAccessJwksCacheForTests();
    const hs256 = await createTestJwt({}, { alg: 'HS256' }, 'kid-hs256');
    await expect(
      verifyAccessJwt(
        hs256.token,
        { teamDomain: 'team.cloudflareaccess.com', aud: 'test-aud' },
        async () => hs256.keys
      )
    ).rejects.toThrow('Unsupported JWT algorithm');

    clearAccessJwksCacheForTests();
    const missingEmail = await createTestJwt({ email: undefined, sub: 'user-123' }, {}, 'kid-no-email');
    await expect(
      verifyAccessJwt(
        missingEmail.token,
        { teamDomain: 'team.cloudflareaccess.com', aud: 'test-aud' },
        async () => missingEmail.keys
      )
    ).rejects.toThrow('missing email');
  });

  it('throttles unknown kid refetches to at most once per 60 seconds', async () => {
    const { token, keys } = await createTestJwt({}, {}, 'unknown-kid');
    let fetchCount = 0;
    const fetcher = async () => {
      fetchCount += 1;
      return keys.map((k) => ({ ...k, kid: 'real-kid' }));
    };

    for (let i = 0; i < 5; i += 1) {
      await expect(
        verifyAccessJwt(
          token,
          { teamDomain: 'team.cloudflareaccess.com', aud: 'test-aud' },
          fetcher
        )
      ).rejects.toThrow('Signing key not found');
    }
    // 1 initial fetch + at most 1 throttled refetch
    expect(fetchCount).toBeLessThanOrEqual(2);
  });

  it('refuses local dev bypass when CF_PAGES or Cf-Connecting-Ip is set or host is non-local', () => {
    const localReq = new Request('http://localhost:8788/api/fit');
    expect(isLocalDevBypassAllowed({ allowUnauthenticatedDev: 'true' }, localReq)).toBe(true);

    expect(
      isLocalDevBypassAllowed({ allowUnauthenticatedDev: 'true', cfPages: '1' }, localReq)
    ).toBe(false);

    const withCfIp = new Request('http://localhost:8788/api/fit', {
      headers: { 'Cf-Connecting-Ip': '203.0.113.5' },
    });
    expect(isLocalDevBypassAllowed({ allowUnauthenticatedDev: 'true' }, withCfIp)).toBe(false);

    const remoteReq = new Request('https://frame-idea-assess.pages.dev/api/fit');
    expect(isLocalDevBypassAllowed({ allowUnauthenticatedDev: 'true' }, remoteReq)).toBe(false);
  });
});

describe('Fail-closed budget, rate limits, origin, streaming body & hashed logs (Group 1, B, 5)', () => {
  it('fails closed with 503 when budget store or rate limiters are missing in production', async () => {
    expect(() => resolveBudgetStore({ OPENROUTER_API_KEY: 'sk-test' }, false)).toThrowError(
      'Budget store not configured.'
    );

    const missingLimiter = await enforceRateLimits({
      rateLimitKey: 'user:a@example.com',
      clientIp: '203.0.113.10',
      isLocalDev: false,
    });
    expect(missingLimiter).toEqual({
      ok: false,
      status: 503,
      error: 'Rate limiter not configured.',
    });

    const throwingLimiter: RateLimitBinding = {
      limit: async () => {
        throw new Error('Binding unavailable');
      },
    };
    const errored = await enforceRateLimits({
      rateLimitKey: 'user:a@example.com',
      clientIp: '203.0.113.10',
      userMinLimiter: throwingLimiter,
      ipLimiter: throwingLimiter,
      isLocalDev: false,
    });
    expect(errored).toEqual({
      ok: false,
      status: 503,
      error: 'Rate limiter unavailable.',
    });

    // KV-backed rate limiter test
    const kvMap = new Map<string, string>();
    const fakeKv = {
      get: async (k: string) => kvMap.get(k) ?? null,
      put: async (k: string, v: string) => {
        kvMap.set(k, v);
      },
    };
    const kvLimiter = createKvRateLimiter(fakeKv, 2, 60);
    expect((await kvLimiter.limit({ key: 'user:test@example.com' })).success).toBe(true);
    expect((await kvLimiter.limit({ key: 'user:test@example.com' })).success).toBe(true);
    expect((await kvLimiter.limit({ key: 'user:test@example.com' })).success).toBe(false);
  });

  it('checks all 3 budget limits before incrementing so denied calls consume 0 quota', async () => {
    const store = new MemoryBudgetStore();
    const now = new Date('2026-12-07T12:00:00Z');
    const limits = { dailyPerUser: 5, dailyGlobal: 1, hourlyPerUser: 5 };

    // First user uses the 1 global slot
    expect((await checkAndConsumeBudget(store, 'user:a@example.com', limits, now)).allowed).toBe(
      true
    );

    // Second user is denied at global step -> their hourly & daily counters must stay 0!
    const denied = await checkAndConsumeBudget(store, 'user:b@example.com', limits, now);
    expect(denied.allowed).toBe(false);
    expect(await store.getCount('hr:2026-12-07T12:user:b@example.com')).toBe(0);
    expect(await store.getCount('day:2026-12-07:user:user:b@example.com')).toBe(0);
  });

  it('caps one logical call (including repair retry) at max 2 budget units', async () => {
    const store = new MemoryBudgetStore();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      // First attempt: valid JSON but fails schema (wrong field)
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ wrong: 1 }) }, finish_reason: 'stop' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      // Second attempt (repair): valid schema
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ ok: true }) }, finish_reason: 'stop' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    const res = await callOpenRouterJson({
      env: { OPENROUTER_API_KEY: 'sk-test' },
      rateLimitKey: 'user:test@example.com',
      systemPrompt: 'sys',
      userPrompt: 'usr',
      schema: z.object({ ok: z.boolean() }),
      maxTokens: 2000,
      budgetStore: store,
    });
    expect(res).toEqual({ ok: true });

    const utcDay = new Date().toISOString().slice(0, 10);
    const used = await store.getCount(`day:${utcDay}:global`);
    expect(used).toBe(2);
    fetchSpy.mockRestore();
  });

  it('requires matching Origin or Sec-Fetch-Site=same-origin', () => {
    const allowed = new Request('https://frame.example.com/api/extract', {
      method: 'POST',
      headers: { Origin: 'https://frame.example.com' },
    });
    const noHeaders = new Request('https://frame.example.com/api/extract', { method: 'POST' });
    expect(isAllowedOrigin(allowed, 'https://frame.example.com')).toBe(true);
    expect(isAllowedOrigin(noHeaders, 'https://frame.example.com')).toBe(false);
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

  it('hashes user identifier with salt and never logs raw email', async () => {
    const hash = await hashIdentifier('alice@example.com', 'my-secret-salt');
    expect(hash).toMatch(/^[a-f0-9]{12}$/);
    expect(hash).not.toContain('alice');
  });
});
