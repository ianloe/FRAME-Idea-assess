import type { Env, RequestData } from '../_middleware';
import { callOpenRouterJson, OpenRouterError } from '../lib/openrouter';
import { parseRequestBody } from '../lib/validate';
import {
  METRICS_SYSTEM_PROMPT,
  MetricsRequestSchema,
  MetricsResponseSchema,
  buildMetricsUserPrompt,
} from '../../src/prompts/metrics';
import type { Metric } from '../../src/schema/assessment';

export const onRequestPost: PagesFunction<Env, string, RequestData> = async (context) => {
  const parsed = await parseRequestBody(context.request, MetricsRequestSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const aiResult = await callOpenRouterJson({
      env: context.env,
      rateLimitKey: context.data.rateLimitKey,
      isLocalDev: context.data.isLocalDev,
      systemPrompt: METRICS_SYSTEM_PROMPT,
      userPrompt: buildMetricsUserPrompt(parsed.data),
      schema: MetricsResponseSchema,
      temperature: 0.2,
      maxTokens: 4000,
    });

    const metrics: Metric[] = aiResult.metrics.map((m, idx) => ({
      id: m.id || `metric-${idx + 1}`,
      name: m.name,
      type: m.type,
      definition: m.definition,
      formula: m.formula,
      target: m.target,
      frequency: m.frequency,
      owner: m.owner,
      frameLink: m.frameLink,
      status: 'proposed',
    }));

    return Response.json({ metrics });
  } catch (err) {
    if (err instanceof OpenRouterError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    return Response.json({ error: 'Unexpected error generating metrics.' }, { status: 500 });
  }
};
