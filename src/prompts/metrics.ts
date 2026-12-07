import { z } from 'zod';
import {
  ExtractedFactsSchema,
  FrameLinkSchema,
  MetricTypeSchema,
} from '../schema/assessment';
import { UNTRUSTED_DATA_INSTRUCTION, wrapUntrustedData } from './shared';

export const METRICS_PROMPT_VERSION = 'v1';

export const MetricsRequestSchema = z
  .object({
    rawText: z.string().max(25_000),
    extractedFacts: ExtractedFactsSchema,
    fitVerdict: z.string().max(200),
    focusSummary: z.string().max(4_000),
  })
  .strict();

export const AiMetricItemSchema = z.object({
  id: z.string().min(1).max(1_000),
  name: z.string().min(1).max(200),
  type: MetricTypeSchema,
  definition: z.string().min(1).max(20_000),
  formula: z.string().max(1_000).optional(),
  target: z.string().min(1).max(1_000),
  frequency: z.string().min(1).max(1_000),
  owner: z.string().max(1_000).optional(),
  frameLink: FrameLinkSchema,
});

export const MetricsResponseSchema = z.object({
  metrics: z.array(AiMetricItemSchema).min(6).max(15),
});

export const METRICS_SYSTEM_PROMPT = `You are a FRAME AI governance and measurement specialist.
${UNTRUSTED_DATA_INSTRUCTION}

Task: Propose 6 to 15 concrete, measurable metrics covering all 6 types:
- "value": operational outcome metrics tied to the Focus Outcome Statement + an adoption metric
- "quality": accuracy, precision/recall, or output quality against ground truth
- "safety": authority boundary violations, escalation rate, hallucination/harmful output rate
- "cost": inference/token cost per unit, latency, or ROI efficiency
- "oversight": human review turnaround, override rate, escalation SLA adherence
- "drift": input data drift, model performance decay, or adoption decay

FRAME principles:
- Prioritise outcomes over raw system activity.
- Targets should reference establishing a pre-deployment baseline where applicable.

Return JSON with this exact shape:
{
  "metrics": [
    {
      "id": "metric-1",
      "name": "Short metric name",
      "type": "value",
      "definition": "What it measures and why it matters",
      "formula": "Optional calculation formula",
      "target": "Concrete target (e.g. -20% vs pre-deployment baseline)",
      "frequency": "Weekly / Monthly / Quarterly",
      "owner": "Suggested role (e.g. Business Owner)",
      "frameLink": "M"
    }
  ]
}`;

export function buildMetricsUserPrompt(input: z.infer<typeof MetricsRequestSchema>): string {
  const ctx = JSON.stringify(
    {
      extractedFacts: input.extractedFacts,
      fitVerdict: input.fitVerdict,
      focusSummary: input.focusSummary,
    },
    null,
    2
  );
  return `Propose FRAME-aligned metrics for this AI deployment:\n\n${wrapUntrustedData('context', ctx)}\n\n${wrapUntrustedData('raw_input', input.rawText.slice(0, 8_000))}`;
}
