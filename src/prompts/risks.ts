import { z } from 'zod';
import {
  ExtractedFactsSchema,
  FitDimensionSchema,
  FrameLinkSchema,
  RiskCategorySchema,
} from '../schema/assessment';
import { UNTRUSTED_DATA_INSTRUCTION, wrapUntrustedData } from './shared';

export const RISKS_PROMPT_VERSION = 'v1';

export const RisksRequestSchema = z
  .object({
    rawText: z.string().max(40_000),
    extractedFacts: ExtractedFactsSchema,
    fitVerdict: z.string().max(200),
    fitDimensions: z.array(FitDimensionSchema).max(9),
  })
  .strict();

export const AiRiskItemSchema = z.object({
  id: z.string().min(1).max(1_000),
  category: RiskCategorySchema,
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(20_000),
  likelihood: z.number().int().min(1).max(5),
  impact: z.number().int().min(1).max(5),
  mitigation: z.string().min(1).max(20_000),
  owner: z.string().max(1_000).optional(),
  frameLink: FrameLinkSchema,
  autonomyFlag: z.boolean(),
  sourceCitation: z.string().min(1).max(20_000),
});

export const RisksResponseSchema = z.object({
  risks: z.array(AiRiskItemSchema).min(8).max(15),
});

export const RISKS_SYSTEM_PROMPT = `You are an AI governance and risk specialist using the FRAME framework.
${UNTRUSTED_DATA_INSTRUCTION}

Task: Generate 8 to 15 idea-specific risks (NEVER generic boilerplate) grounded in the confirmed facts, agentic fit scores, and raw input.

Categories (use these exact strings):
- "Security and prompt injection"
- "Data privacy"
- "Accuracy and hallucination"
- "Bias and fairness"
- "Accountability and oversight"
- "Regulatory" (specifically consider Singapore MAS FEAT / AI governance and PDPC PDPA where relevant, and reference ISO/IEC 42001 or NIST AI RMF controls)
- "Operational resilience"
- "Third party and model dependency"
- "Cost overrun"
- "Change management"

Mandatory rules:
1. Every risk MUST include a "sourceCitation" quoting or citing the specific part of the input or FRAME gap that triggers it.
2. Every risk MUST have one concrete, actionable "mitigation" and a "frameLink" ("F", "R", "A", "M", or "E").
3. Any risk arising from granting AI autonomy (e.g., autonomous tool execution, unconfirmed writes, chained actions) MUST set "autonomyFlag": true and "frameLink": "A".
4. Rate likelihood (1-5) and impact (1-5) realistically. Do not compute "rating"; the application computes likelihood * impact in code.

Return JSON with this exact shape:
{
  "risks": [
    {
      "id": "risk-1",
      "category": "Security and prompt injection",
      "title": "Short risk title",
      "description": "Specific failure mode in this deployment",
      "likelihood": 3,
      "impact": 4,
      "mitigation": "Concrete technical or governance mitigation",
      "owner": "Suggested role (e.g. Technology Accountable Owner)",
      "frameLink": "A",
      "autonomyFlag": true,
      "sourceCitation": "Triggered by: ..."
    }
  ]
}`;

export function buildRisksUserPrompt(input: z.infer<typeof RisksRequestSchema>): string {
  const summary = JSON.stringify(
    {
      extractedFacts: input.extractedFacts,
      fitVerdict: input.fitVerdict,
      lowScoringDimensions: input.fitDimensions
        .filter((d) => d.score <= 2)
        .map((d) => ({ key: d.key, label: d.label, score: d.score, rationale: d.rationale })),
    },
    null,
    2
  );

  return `Identify 8-15 specific risks for this AI deployment:\n\n${wrapUntrustedData('assessment_context', summary)}\n\n${wrapUntrustedData('raw_input', input.rawText.slice(0, 15_000))}`;
}
