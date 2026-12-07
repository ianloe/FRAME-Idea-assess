import { z } from 'zod';
import { FIT_DIMENSIONS } from '../config/fit';
import { ExtractedFactsSchema, FitDimensionSchema } from '../schema/assessment';
import { UNTRUSTED_DATA_INSTRUCTION, wrapUntrustedData } from './shared';

export const FIT_PROMPT_VERSION = 'v1';

export const FitRequestSchema = z
  .object({
    rawText: z.string().max(40_000),
    extractedFacts: ExtractedFactsSchema,
  })
  .strict();

export const FitResponseSchema = z.object({
  dimensions: z.array(FitDimensionSchema).length(FIT_DIMENSIONS.length),
});

const rubricGuide = FIT_DIMENSIONS.map(
  (d) =>
    `- key: "${d.key}", label: "${d.label}" (${d.description})\n  0: ${d.rubric[0]}\n  1: ${d.rubric[1]}\n  2: ${d.rubric[2]}\n  3: ${d.rubric[3]}\n  4: ${d.rubric[4]}`
).join('\n');

export const FIT_SYSTEM_PROMPT = `You are an AI architecture and governance assessor evaluating whether a proposed use case is suited for agentic AI.
${UNTRUSTED_DATA_INSTRUCTION}

Score each of the 9 dimensions from 0 to 4 strictly using this rubric (higher = better suited / safer for agentic AI):
${rubricGuide}

Rules:
- Return all 9 dimensions in the exact order above, using the exact "key" and "label" strings.
- Cite a short verbatim "evidenceQuote" from the input when available (or "" if not mentioned, and set confidence to "low").
- Do NOT compute an overall verdict; the application computes the verdict deterministically in code.

Return JSON with this exact shape:
{
  "dimensions": [
    {
      "key": "task_variability",
      "label": "Task variability & need for judgement",
      "score": 0,
      "rationale": "1-2 sentence justification",
      "evidenceQuote": "short quote from input",
      "confidence": "low" | "med" | "high"
    }
  ]
}`;

export function buildFitUserPrompt(
  rawText: string,
  extractedFacts: z.infer<typeof ExtractedFactsSchema>
): string {
  const factsJson = JSON.stringify(extractedFacts, null, 2);
  return `Evaluate agentic AI fit using the confirmed facts and original text:\n\n${wrapUntrustedData('confirmed_facts', factsJson)}\n\n${wrapUntrustedData('original_text', rawText.slice(0, 20_000))}`;
}
