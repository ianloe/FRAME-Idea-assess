import type { Env, RequestData } from '../_middleware';
import { callOpenRouterJson, OpenRouterError } from '../lib/openrouter';
import { parseRequestBody } from '../lib/validate';
import {
  PLAN_SYSTEM_PROMPT,
  PlanRequestSchema,
  PlanResponseSchema,
  buildPlanUserPrompt,
} from '../../src/prompts/plan';
import type { Phase } from '../../src/schema/assessment';

export const onRequestPost: PagesFunction<Env, string, RequestData> = async (context) => {
  const parsed = await parseRequestBody(context.request, PlanRequestSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const aiResult = await callOpenRouterJson({
      env: context.env,
      rateLimitKey: context.data.rateLimitKey,
      isLocalDev: context.data.isLocalDev,
      systemPrompt: PLAN_SYSTEM_PROMPT,
      userPrompt: buildPlanUserPrompt(parsed.data),
      schema: PlanResponseSchema,
      temperature: 0.2,
      maxTokens: 4000,
    });

    const phases: Phase[] = aiResult.phases.map((p, pIdx) => ({
      id: p.id || `phase-${pIdx + 1}`,
      name: p.name,
      objective: p.objective,
      exitGate: p.exitGate,
      tasks: p.tasks.map((t, tIdx) => ({
        id: t.id || `task-${pIdx + 1}-${tIdx + 1}`,
        title: t.title,
        description: t.description,
        owner: t.owner,
        dependsOn: t.dependsOn,
        effort: t.effort,
        frameLink: t.frameLink,
        status: 'todo',
      })),
    }));

    return Response.json({ phases });
  } catch (err) {
    if (err instanceof OpenRouterError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    return Response.json({ error: 'Unexpected error generating action plan.' }, { status: 500 });
  }
};
