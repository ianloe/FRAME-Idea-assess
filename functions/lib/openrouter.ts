import { z } from 'zod';
import type { Env } from '../_middleware';
import {
  BudgetLimits,
  BudgetStore,
  DurableObjectBudgetStore,
  KvBudgetStore,
  MemoryBudgetStore,
  checkAndConsumeBudget,
} from './budget';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_MODEL = 'nvidia/nemotron-3.5-super-vl:free';
const UPSTREAM_TOTAL_TIMEOUT_MS = 22_000;
const MIN_RETRY_BUDGET_MS = 4_000;

const fallbackMemoryStore = new MemoryBudgetStore();

export class OpenRouterError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = 'OpenRouterError';
    this.status = status;
  }
}

interface CallOpenRouterOptions<T extends z.ZodTypeAny> {
  env: Env;
  rateLimitKey: string;
  systemPrompt: string;
  userPrompt: string;
  schema: T;
  temperature?: number;
  maxTokens?: number;
  budgetStore?: BudgetStore;
  isLocalDev?: boolean;
}

function stripMarkdownFences(text: string): string {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export function resolveBudgetStore(env: Env, isLocalDev = false): BudgetStore {
  if (env.BUDGET_DO) return new DurableObjectBudgetStore(env.BUDGET_DO);
  if (env.BUDGET_KV) return new KvBudgetStore(env.BUDGET_KV);
  if (isLocalDev) return fallbackMemoryStore;
  throw new OpenRouterError('Budget store not configured.', 503);
}

export function resolveBudgetLimits(env: Env): BudgetLimits {
  return {
    dailyPerUser: Number(env.DAILY_CALLS_PER_USER) || 100,
    dailyGlobal: Number(env.DAILY_CALLS_GLOBAL) || 500,
    hourlyPerUser: Number(env.HOURLY_CALLS_PER_USER) || 60,
  };
}

async function fetchCompletion(
  apiKey: string,
  model: string,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  temperature: number,
  maxTokens: number,
  timeoutMs: number,
  referer?: string
): Promise<{ content: string; finishReason?: string }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'X-Title': 'FRAME Idea Assessor',
  };
  if (referer) {
    headers['HTTP-Referer'] = referer;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1_000, timeoutMs));

  let res: Response;
  try {
    res = await fetch(OPENROUTER_URL, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages,
      }),
    });
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      throw new OpenRouterError('Upstream AI request timed out. Please try again.', 504);
    }
    throw new OpenRouterError('Failed to reach upstream AI provider.', 502);
  }

  if (!res.ok) {
    clearTimeout(timer);
    if (res.status === 429) {
      throw new OpenRouterError('Upstream AI provider rate limit reached. Please retry shortly.', 429);
    }
    throw new OpenRouterError(`Upstream AI provider error (HTTP ${res.status}).`, 502);
  }

  let data: {
    choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
  };
  try {
    data = await Promise.race([
      res.json() as Promise<typeof data>,
      new Promise<never>((_, reject) => {
        setTimeout(() => {
          controller.abort();
          reject(new OpenRouterError('Upstream AI response timed out. Please try again.', 504));
        }, Math.max(1_000, timeoutMs));
      }),
    ]);
  } catch (err) {
    if (err instanceof OpenRouterError) throw err;
    if (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      throw new OpenRouterError('Upstream AI response timed out. Please try again.', 504);
    }
    throw new OpenRouterError('Upstream AI provider returned malformed JSON.', 502);
  } finally {
    clearTimeout(timer);
  }

  const choice = data.choices?.[0];
  const content = choice?.message?.content;
  if (!content || typeof content !== 'string') {
    throw new OpenRouterError('AI provider returned an empty response.', 502);
  }

  return { content, finishReason: choice?.finish_reason };
}

function validateJsonString<T extends z.ZodTypeAny>(
  rawContent: string,
  schema: T
):
  | { ok: true; data: z.infer<T> }
  | { ok: false; validJsonText: boolean; error: string } {
  const cleaned = stripMarkdownFences(rawContent);
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch {
    return { ok: false, validJsonText: false, error: 'Response was not valid JSON.' };
  }

  const result = schema.safeParse(parsedJson);
  if (!result.success) {
    const summary = result.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
      .join('; ');
    return { ok: false, validJsonText: true, error: `Schema mismatch: ${summary}` };
  }

  return { ok: true, data: result.data };
}

export async function callOpenRouterJson<T extends z.ZodTypeAny>({
  env,
  rateLimitKey,
  systemPrompt,
  userPrompt,
  schema,
  temperature = 0.1,
  maxTokens = 2000,
  budgetStore,
  isLocalDev = false,
}: CallOpenRouterOptions<T>): Promise<z.infer<T>> {
  if (env.AI_DISABLED === 'true') {
    throw new OpenRouterError('AI service is temporarily disabled by administrator.', 503);
  }

  const apiKey = env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new OpenRouterError(
      'Server configuration error: OPENROUTER_API_KEY is not configured.',
      500
    );
  }

  const store = budgetStore ?? resolveBudgetStore(env, isLocalDev);
  const limits = resolveBudgetLimits(env);

  // Reserve 1 unit for the initial call
  const firstBudget = await checkAndConsumeBudget(store, rateLimitKey, limits, new Date(), 1);
  if (!firstBudget.allowed) {
    throw new OpenRouterError(firstBudget.reason ?? 'Daily AI budget exceeded.', 429);
  }

  const model = env.OPENROUTER_MODEL || DEFAULT_MODEL;
  const referer = env.APP_ORIGIN || env.ALLOWED_ORIGINS?.split(',')[0]?.trim();
  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];

  const deadline = Date.now() + UPSTREAM_TOTAL_TIMEOUT_MS;
  const firstAttempt = await fetchCompletion(
    apiKey,
    model,
    messages,
    temperature,
    maxTokens,
    UPSTREAM_TOTAL_TIMEOUT_MS,
    referer
  );
  const firstValidation = validateJsonString(firstAttempt.content, schema);
  if (firstValidation.ok) {
    return firstValidation.data;
  }

  // Only retry if the first response was valid JSON text (not truncated/empty/non-JSON)
  if (!firstValidation.validJsonText || firstAttempt.finishReason === 'length') {
    throw new OpenRouterError(
      `AI returned incomplete or invalid JSON (${firstValidation.error}). Please try again.`,
      502
    );
  }

  const remainingMs = deadline - Date.now();
  if (remainingMs < MIN_RETRY_BUDGET_MS) {
    throw new OpenRouterError(
      `AI response did not match schema (${firstValidation.error}) and insufficient time remained for retry. Please try again or switch to a faster model.`,
      504
    );
  }

  // Reserve 1 additional unit for the single repair retry (max 2 units total per logical call)
  const retryBudget = await checkAndConsumeBudget(store, rateLimitKey, limits, new Date(), 1);
  if (!retryBudget.allowed) {
    throw new OpenRouterError(retryBudget.reason ?? 'Daily AI budget exceeded.', 429);
  }

  const repairMaxTokens = Math.min(maxTokens, 1500);
  const repairMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    ...messages,
    { role: 'assistant', content: firstAttempt.content },
    {
      role: 'user',
      content: `Your previous response failed schema validation (${firstValidation.error}). Return ONLY a valid JSON object matching the exact requested schema, with no markdown fences or extra commentary.`,
    },
  ];

  const secondAttempt = await fetchCompletion(
    apiKey,
    model,
    repairMessages,
    0,
    repairMaxTokens,
    remainingMs,
    referer
  );
  const secondValidation = validateJsonString(secondAttempt.content, schema);
  if (secondValidation.ok) {
    return secondValidation.data;
  }

  throw new OpenRouterError(
    `AI returned invalid structured output after retry (${secondValidation.error}). Please try again.`,
    502
  );
}
