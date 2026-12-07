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
  getCount(key: string): Promise<number>;
  increment(key: string, units: number, ttlSeconds: number): Promise<number>;
}

/**
 * KV-backed budget store (best-effort; OpenRouter key credit limit is the hard cap).
 */
export class KvBudgetStore implements BudgetStore {
  constructor(private kv: KVNamespace) {}

  async getCount(key: string): Promise<number> {
    const raw = await this.kv.get(key);
    return raw ? Number(raw) || 0 : 0;
  }

  async increment(key: string, units: number, ttlSeconds: number): Promise<number> {
    const current = await this.getCount(key);
    const next = current + units;
    await this.kv.put(key, String(next), { expirationTtl: ttlSeconds });
    return next;
  }
}

/**
 * In-memory store for unit tests and local dev ONLY.
 */
export class MemoryBudgetStore implements BudgetStore {
  private map = new Map<string, { count: number; expiresAt: number }>();

  async getCount(key: string, now: number = Date.now()): Promise<number> {
    const existing = this.map.get(key);
    if (!existing || existing.expiresAt <= now) return 0;
    return existing.count;
  }

  async increment(
    key: string,
    units: number,
    ttlSeconds: number,
    now: number = Date.now()
  ): Promise<number> {
    const existing = this.map.get(key);
    if (!existing || existing.expiresAt <= now) {
      this.map.set(key, { count: units, expiresAt: now + ttlSeconds * 1000 });
      return units;
    }
    existing.count += units;
    return existing.count;
  }
}

/**
 * Durable Object implementation for strict atomic daily & hourly call counting
 * (if deployed as a separate DO Worker bound via script_name).
 */
export class BudgetTracker {
  constructor(private state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405 });
    }
    const body = (await request.json()) as {
      action: 'get' | 'increment';
      key: string;
      units?: number;
      ttlSeconds?: number;
    };
    const now = Date.now();
    const record = await this.state.storage.get<{ count: number; expiresAt: number }>(body.key);
    const activeCount = record && record.expiresAt > now ? record.count : 0;

    if (body.action === 'get') {
      return Response.json({ count: activeCount });
    }

    const units = body.units ?? 1;
    const ttlSeconds = body.ttlSeconds ?? 86400;
    const nextCount = activeCount + units;
    const expiresAt = record && record.expiresAt > now ? record.expiresAt : now + ttlSeconds * 1000;
    await this.state.storage.put(body.key, { count: nextCount, expiresAt });
    return Response.json({ count: nextCount });
  }
}

export class DurableObjectBudgetStore implements BudgetStore {
  constructor(private ns: DurableObjectNamespace) {}

  private getStub() {
    return this.ns.get(this.ns.idFromName('global-budget-v1'));
  }

  async getCount(key: string): Promise<number> {
    const res = await this.getStub().fetch('https://budget.internal/op', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'get', key }),
    });
    const data = (await res.json()) as { count: number };
    return data.count;
  }

  async increment(key: string, units: number, ttlSeconds: number): Promise<number> {
    const res = await this.getStub().fetch('https://budget.internal/op', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'increment', key, units, ttlSeconds }),
    });
    const data = (await res.json()) as { count: number };
    return data.count;
  }
}

/**
 * Checks all three limits (hourly user, daily user, daily global) BEFORE
 * incrementing any counter, so a denied request never consumes partial quota.
 */
export async function checkAndConsumeBudget(
  store: BudgetStore,
  rateLimitKey: string,
  limits: BudgetLimits,
  now: Date = new Date(),
  units: number = 1
): Promise<BudgetCheckResult> {
  const utcDay = now.toISOString().slice(0, 10);
  const utcHour = now.toISOString().slice(0, 13);

  const hourKey = `hr:${utcHour}:${rateLimitKey}`;
  const userDayKey = `day:${utcDay}:user:${rateLimitKey}`;
  const globalDayKey = `day:${utcDay}:global`;

  const [hourCount, userDayCount, globalDayCount] = await Promise.all([
    store.getCount(hourKey),
    store.getCount(userDayKey),
    store.getCount(globalDayKey),
  ]);

  if (hourCount + units > limits.hourlyPerUser) {
    return {
      allowed: false,
      reason: `Hourly limit (${limits.hourlyPerUser} AI calls/hour) reached for your account. Please try again later.`,
      retryAfterSec: 3600,
    };
  }

  if (userDayCount + units > limits.dailyPerUser) {
    return {
      allowed: false,
      reason: `Daily user cap (${limits.dailyPerUser} AI calls/UTC day) reached. Please try again tomorrow.`,
      retryAfterSec: 86400,
    };
  }

  if (globalDayCount + units > limits.dailyGlobal) {
    return {
      allowed: false,
      reason: `Global daily AI capacity (${limits.dailyGlobal} calls/UTC day) has been reached.`,
      retryAfterSec: 86400,
    };
  }

  await Promise.all([
    store.increment(hourKey, units, 3600),
    store.increment(userDayKey, units, 86400),
    store.increment(globalDayKey, units, 86400),
  ]);

  return { allowed: true };
}
