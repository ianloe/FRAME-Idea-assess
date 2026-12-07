import { z } from 'zod';
import { ExtractedFactsSchema, FrameLinkSchema } from '../schema/assessment';
import { UNTRUSTED_DATA_INSTRUCTION, wrapUntrustedData } from './shared';

export const PLAN_PROMPT_VERSION = 'v1';

export const PlanRequestSchema = z
  .object({
    extractedFacts: ExtractedFactsSchema,
    fitVerdict: z.string().max(200),
    blockingDimensions: z.array(z.string().max(200)).max(12),
    topRiskTitles: z.array(z.string().max(200)).max(15),
    openFrameCount: z.number().int().min(0).max(500),
  })
  .strict();

export const AiTaskSchema = z.object({
  id: z.string().min(1).max(1_000),
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(20_000),
  owner: z.string().max(1_000).optional(),
  dependsOn: z.array(z.string().max(1_000)).max(20).default([]),
  effort: z.enum(['S', 'M', 'L']),
  frameLink: FrameLinkSchema.optional(),
});

export const AiPhaseSchema = z.object({
  id: z.string().min(1).max(1_000),
  name: z.string().min(1).max(200),
  objective: z.string().min(1).max(20_000),
  exitGate: z.string().min(1).max(20_000),
  tasks: z.array(AiTaskSchema).min(2).max(6),
});

export const PlanResponseSchema = z.object({
  phases: z.array(AiPhaseSchema).min(3).max(5),
});

export const PLAN_SYSTEM_PROMPT = `You are an enterprise AI delivery and FRAME governance lead.
${UNTRUSTED_DATA_INSTRUCTION}

Task: Generate a realistic 3-to-5 phase action plan taking this idea from concept to governed production.
Incorporate:
- Resolving any blocking fit dimensions and open FRAME pre-deployment checklist items before go-live.
- Technical enforcement of Tier 1/2/3 Authority boundaries and adversarial testing.
- Pre-deployment baseline measurement for outcome metrics.
- 30-day check-in, 90-day cycle review, and ongoing Evaluation cadence.

Return JSON with this exact shape:
{
  "phases": [
    {
      "id": "phase-1",
      "name": "Phase 1: Governance & Feasibility Baseline",
      "objective": "Clear objective for this phase",
      "exitGate": "Concrete sign-off criteria to advance",
      "tasks": [
        {
          "id": "task-1-1",
          "title": "Actionable task title",
          "description": "What needs to be done",
          "owner": "Suggested role",
          "dependsOn": [],
          "effort": "S" | "M" | "L",
          "frameLink": "F" | "R" | "A" | "M" | "E"
        }
      ]
    }
  ]
}`;

export function buildPlanUserPrompt(input: z.infer<typeof PlanRequestSchema>): string {
  return `Generate a phased action plan from this assessment context:\n\n${wrapUntrustedData('assessment_summary', JSON.stringify(input, null, 2))}`;
}
