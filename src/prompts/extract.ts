import { z } from 'zod';
import { ExtractedFactsSchema } from '../schema/assessment';
import { UNTRUSTED_DATA_INSTRUCTION, wrapUntrustedData } from './shared';

export const EXTRACT_PROMPT_VERSION = 'v1';

export const ExtractRequestSchema = z
  .object({
    rawText: z
      .string()
      .min(20, 'Please provide at least 20 characters of business case text.')
      .max(95_000),
  })
  .strict();

export const ExtractResponseSchema = z.object({
  suggestedTitle: z.string().min(1).max(200),
  extractedFacts: ExtractedFactsSchema,
});

export const EXTRACT_SYSTEM_PROMPT = `You are a senior AI governance and business analyst.
${UNTRUSTED_DATA_INSTRUCTION}

Task: Extract the factual business-case elements from the untrusted input text.
Do not invent facts that are not supported by the input. If something is missing or unclear, state that it is not specified in the input.

Return a JSON object with this exact shape:
{
  "suggestedTitle": "Short 3-7 word title for this AI initiative",
  "extractedFacts": {
    "problem": "Core problem or inefficiency being addressed",
    "users": "Target users, customers, or affected populations",
    "process": "Current workflow and where AI is proposed to intervene",
    "data": "Data sources, formats, systems, and availability mentioned",
    "valueHypothesis": "Expected operational or business outcome",
    "constraints": ["Explicit technical, budget, timeline, or compliance constraints"],
    "assumptions": ["Implicit or explicit assumptions that need validation"]
  }
}`;

export function buildExtractUserPrompt(rawText: string): string {
  return `Extract the key facts from the following business case:\n\n${wrapUntrustedData('business_case', rawText)}`;
}
