import type { Env, RequestData } from '../_middleware';
import { callOpenRouterJson, OpenRouterError } from '../lib/openrouter';
import { parseRequestBody } from '../lib/validate';
import {
  FIT_SYSTEM_PROMPT,
  FitRequestSchema,
  FitResponseSchema,
  buildFitUserPrompt,
} from '../../src/prompts/fit';
import { computeFitVerdict } from '../../src/config/fit';

export const onRequestPost: PagesFunction<Env, string, RequestData> = async (context) => {
  const parsed = await parseRequestBody(context.request, FitRequestSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const aiResult = await callOpenRouterJson({
      env: context.env,
      rateLimitKey: context.data.rateLimitKey,
      isLocalDev: context.data.isLocalDev,
      systemPrompt: FIT_SYSTEM_PROMPT,
      userPrompt: buildFitUserPrompt(parsed.data.rawText, parsed.data.extractedFacts),
      schema: FitResponseSchema,
      temperature: 0.1,
      maxTokens: 2000,
    });

    const computed = computeFitVerdict(aiResult.dimensions);

    return Response.json({
      dimensions: aiResult.dimensions,
      verdict: computed.verdict,
      verdictRationale: computed.rationale,
      blockingDimensions: computed.blockingDimensions,
      totalScore: computed.totalScore,
      maxScore: computed.maxScore,
    });
  } catch (err) {
    if (err instanceof OpenRouterError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    return Response.json({ error: 'Unexpected error during fit analysis.' }, { status: 500 });
  }
};
