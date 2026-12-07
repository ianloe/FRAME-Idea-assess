export interface BudgetLimits {
  dailyPerUser: number;
  dailyGlobal: number;
  hourlyPerUser: number;
}

export interface BudgetCheckResult {
  allowed: boolean;
  reason?: string;
  retryAfterSec?: number;
}

export interface BudgetStore {
  incrementAndCheck(key: string, limit: number, ttlSeconds: number): Promise<{ allowed: boolean; count: number }>;
}

/**
 * KV-backed budget store (best-effort atomic increment; use Durable Object for strict atomicity).
 */
export class KvBudgetStore implements BudgetStore {
  constructor(private kv: KVNamespace) {}

  async incrementAndCheck(
    key: string,
    limit: number,
    ttlSeconds: number
  ): Promise<{ allowed: boolean; count: number }> {
    const raw = await this.kv.get(key);
    const current = raw ? Number(raw) : 0;
    if (current >= limit) {
      return { allowed: false, count: current };
    }
    const next = current + 1;
    await this.kv.put(key, String(next), { expirationTtl: ttlSeconds });
    return { allowed: true, count: next };
  }
}

/**
 * In-memory fallback store for unit tests and local dev when KV/DO is not bound.
 */
export class MemoryBudgetStore implements BudgetStore {
  private map = new Map<string, { count: number; expiresAt: number }>();

  async incrementAndCheck(
    key: string,
    limit: number,
    ttlSeconds: number,
    now: number = Date.now()
  ): Promise<{ allowed: boolean; count: number }> {
    const existing = this.map.get(key);
    if (!existing || existing.expiresAt <= now) {
      if (limit <= 0) return { allowed: false, count: 0 };
      this.map.set(key, { count: 1, expiresAt: now + ttlSeconds * 1000 });
      return { allowed: true, count: 1 };
    }
    if (existing.count >= limit) {
      return { allowed: false, count: existing.count };
    }
    existing.count += 1;
    return { allowed: true, count: existing.count };
  }
}

/**
 * Durable Object implementation for strict atomic daily & hourly call counting.
 */
export class BudgetTracker {
  constructor(private state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405 });
    }
    const { key, limit, ttlSeconds } = (await request.json()) as {
      key: string;
      limit: number;
      ttlSeconds: number;
    };
    const now = Date.now();
    const record = await this.state.storage.get<{ count: number; expiresAt: number }>(key);
    if (!record || record.expiresAt <= now) {
      if (limit <= 0) {
        return Response.json({ allowed: false, count: 0 });
      }
      await this.state.storage.put(key, { count: 1, expiresAt: now + ttlSeconds * 1000 });
      return Response.json({ allowed: true, count: 1 });
    }
    if (record.count >= limit) {
      return Response.json({ allowed: false, count: record.count });
    }
    const nextCount = record.count + 1;
    await this.state.storage.put(key, { count: nextCount, expiresAt: record.expiresAt });
    return Response.json({ allowed: true, count: nextCount });
  }
}

export class DurableObjectBudgetStore implements BudgetStore {
  constructor(private ns: DurableObjectNamespace) {}

  async incrementAndCheck(
    key: string,
    limit: number,
    ttlSeconds: number
  ): Promise<{ allowed: boolean; count: number }> {
    const id = this.ns.idFromName('global-budget-v1');
    const stub = this.ns.get(id);
    const res = await stub.fetch('https://budget.internal/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, limit, ttlSeconds }),
    });
    return (await res.json()) as { allowed: boolean; count: number };
  }
}

export async function checkAndConsumeBudget(
  store: BudgetStore,
  userEmail: string,
  limits: BudgetLimits,
  now: Date = new Date()
): Promise<BudgetCheckResult> {
  const utcDay = now.toISOString().slice(0, 10); // YYYY-MM-DD
  const utcHour = now.toISOString().slice(0, 13); // YYYY-MM-DDTHH

  const hourRes = await store.incrementAndCheck(
    `hr:${utcHour}:${userEmail}`,
    limits.hourlyPerUser,
    3600
  );
  if (!hourRes.allowed) {
    return {
      allowed: false,
      reason: `Hourly limit (${limits.hourlyPerUser} AI calls/hour) reached for your account. Please try again later.`,
      retryAfterSec: 3600,
    };
  }

  const userRes = await store.incrementAndCheck(
    `day:${utcDay}:user:${userEmail}`,
    limits.dailyPerUser,
    86400
  );
  if (!userRes.allowed) {
    return {
      allowed: false,
      reason: `Daily user cap (${limits.dailyPerUser} AI calls/UTC day) reached. Please try again tomorrow.`,
      retryAfterSec: 86400,
    };
  }

  const globalRes = await store.incrementAndCheck(
    `day:${utcDay}:global`,
    limits.dailyGlobal,
    86400
  );
  if (!globalRes.allowed) {
    return {
      allowed: false,
      reason: `Global daily AI capacity (${limits.dailyGlobal} calls/UTC day) has been reached.`,
      retryAfterSec: 86400,
    };
  }

  return { allowed: true };
}
