import type { Env } from '../_middleware';
import { callOpenRouterJson, OpenRouterError } from '../lib/openrouter';
import { parseRequestBody } from '../lib/validate';
import {
  FRAME_QUESTIONS_SYSTEM_PROMPT,
  FrameDraftResponseSchema,
  FrameQuestionsRequestSchema,
  buildFrameQuestionsUserPrompt,
} from '../../src/prompts/frameQuestions';

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const parsed = await parseRequestBody(context.request, FrameQuestionsRequestSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const result = await callOpenRouterJson({
      env: context.env,
      systemPrompt: FRAME_QUESTIONS_SYSTEM_PROMPT,
      userPrompt: buildFrameQuestionsUserPrompt(parsed.data),
      schema: FrameDraftResponseSchema,
      temperature: 0.2,
    });

    return Response.json(result);
  } catch (err) {
    if (err instanceof OpenRouterError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    return Response.json(
      { error: 'Unexpected error generating FRAME questions.' },
      { status: 500 }
    );
  }
};
