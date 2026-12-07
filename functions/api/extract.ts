import type { Env, RequestData } from '../_middleware';
import { callOpenRouterJson, OpenRouterError } from '../lib/openrouter';
import { parseRequestBody } from '../lib/validate';
import {
  EXTRACT_SYSTEM_PROMPT,
  ExtractRequestSchema,
  ExtractResponseSchema,
  buildExtractUserPrompt,
} from '../../src/prompts/extract';

export const onRequestPost: PagesFunction<Env, string, RequestData> = async (context) => {
  const parsed = await parseRequestBody(context.request, ExtractRequestSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const result = await callOpenRouterJson({
      env: context.env,
      rateLimitKey: context.data.rateLimitKey,
      isLocalDev: context.data.isLocalDev,
      systemPrompt: EXTRACT_SYSTEM_PROMPT,
      userPrompt: buildExtractUserPrompt(parsed.data.rawText),
      schema: ExtractResponseSchema,
      temperature: 0.1,
      maxTokens: 2000,
    });
    return Response.json(result);
  } catch (err) {
    if (err instanceof OpenRouterError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    return Response.json({ error: 'Unexpected error during extraction.' }, { status: 500 });
  }
};
