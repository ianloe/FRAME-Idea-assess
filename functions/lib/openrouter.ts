import { z } from 'zod';
import type { Env } from '../_middleware';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_MODEL = 'google/gemini-2.5-flash';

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
  systemPrompt: string;
  userPrompt: string;
  schema: T;
  temperature?: number;
}

function stripMarkdownFences(text: string): string {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

async function fetchCompletion(
  apiKey: string,
  model: string,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  temperature: number
): Promise<string> {
  const res = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'X-Title': 'FRAME Idea Assessor',
    },
    body: JSON.stringify({
      model,
      temperature,
      response_format: { type: 'json_object' },
      messages,
    }),
  });

  if (!res.ok) {
    if (res.status === 429) {
      throw new OpenRouterError('Upstream AI provider rate limit reached. Please retry shortly.', 429);
    }
    throw new OpenRouterError(`Upstream AI provider error (HTTP ${res.status}).`, 502);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const content = data.choices?.[0]?.message?.content;
  if (!content || typeof content !== 'string') {
    throw new OpenRouterError('AI provider returned an empty response.', 502);
  }

  return content;
}

function validateJsonString<T extends z.ZodTypeAny>(
  rawContent: string,
  schema: T
): { ok: true; data: z.infer<T> } | { ok: false; error: string } {
  const cleaned = stripMarkdownFences(rawContent);
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch {
    return { ok: false, error: 'Response was not valid JSON.' };
  }

  const result = schema.safeParse(parsedJson);
  if (!result.success) {
    const summary = result.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
      .join('; ');
    return { ok: false, error: `Schema mismatch: ${summary}` };
  }

  return { ok: true, data: result.data };
}

export async function callOpenRouterJson<T extends z.ZodTypeAny>({
  env,
  systemPrompt,
  userPrompt,
  schema,
  temperature = 0.1,
}: CallOpenRouterOptions<T>): Promise<z.infer<T>> {
  const apiKey = env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new OpenRouterError(
      'Server configuration error: OPENROUTER_API_KEY is not configured.',
      500
    );
  }

  const model = env.OPENROUTER_MODEL || DEFAULT_MODEL;
  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];

  const firstAttempt = await fetchCompletion(apiKey, model, messages, temperature);
  const firstValidation = validateJsonString(firstAttempt, schema);
  if (firstValidation.ok) {
    return firstValidation.data;
  }

  // Retry once with a repair prompt
  const repairMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    ...messages,
    { role: 'assistant', content: firstAttempt },
    {
      role: 'user',
      content: `Your previous response failed JSON/schema validation (${firstValidation.error}). Return ONLY a valid JSON object matching the exact requested schema, with no markdown fences or extra commentary.`,
    },
  ];

  const secondAttempt = await fetchCompletion(apiKey, model, repairMessages, 0);
  const secondValidation = validateJsonString(secondAttempt, schema);
  if (secondValidation.ok) {
    return secondValidation.data;
  }

  throw new OpenRouterError(
    `AI returned invalid structured output after retry (${secondValidation.error}). Please try again.`,
    502
  );
}
