import type { Env, RequestData } from '../_middleware';
import { callOpenRouterJson, OpenRouterError } from '../lib/openrouter';
import { parseRequestBody } from '../lib/validate';
import {
  RISKS_SYSTEM_PROMPT,
  RisksRequestSchema,
  RisksResponseSchema,
  buildRisksUserPrompt,
} from '../../src/prompts/risks';
import { computeRiskRating, type Risk } from '../../src/schema/assessment';

export const onRequestPost: PagesFunction<Env, string, RequestData> = async (context) => {
  const parsed = await parseRequestBody(context.request, RisksRequestSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const aiResult = await callOpenRouterJson({
      env: context.env,
      rateLimitKey: context.data.rateLimitKey,
      isLocalDev: context.data.isLocalDev,
      systemPrompt: RISKS_SYSTEM_PROMPT,
      userPrompt: buildRisksUserPrompt(parsed.data),
      schema: RisksResponseSchema,
      temperature: 0.2,
      maxTokens: 4000,
    });

    const risks: Risk[] = aiResult.risks.map((item, idx) => {
      const autonomyFlag = item.autonomyFlag || item.frameLink === 'A';
      return {
        id: item.id || `risk-${idx + 1}`,
        category: item.category,
        title: item.title,
        description: item.description,
        likelihood: item.likelihood,
        impact: item.impact,
        rating: computeRiskRating(item.likelihood, item.impact),
        mitigation: item.mitigation,
        owner: item.owner,
        frameLink: autonomyFlag ? 'A' : item.frameLink,
        autonomyFlag,
        sourceCitation: item.sourceCitation,
        status: 'proposed',
      };
    });

    return Response.json({ risks });
  } catch (err) {
    if (err instanceof OpenRouterError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    return Response.json({ error: 'Unexpected error during risk generation.' }, { status: 500 });
  }
};
