import { z } from 'zod';
import { FRAME_DIMENSIONS, FRAME_ORDER } from '../config/frame';
import { ExtractedFactsSchema, FrameLinkSchema } from '../schema/assessment';
import { UNTRUSTED_DATA_INSTRUCTION, wrapUntrustedData } from './shared';

export const FRAME_QUESTIONS_PROMPT_VERSION = 'v1';

export const FrameQuestionsRequestSchema = z.object({
  rawText: z.string().max(40_000),
  extractedFacts: ExtractedFactsSchema,
  fitVerdict: z.string(),
  acceptedRiskTitles: z.array(z.string()).max(30),
});

export const FrameDraftResponseSchema = z.object({
  dimensions: z.object({
    F: z.object({
      seededAnswers: z.array(
        z.object({
          id: z.string(),
          suggestedAnswer: z.string(),
          skipRecommended: z.boolean().default(false),
        })
      ),
      followUpQuestions: z
        .array(
          z.object({
            id: z.string().min(1),
            text: z.string().min(1),
            suggestedAnswer: z.string().default(''),
          })
        )
        .max(3),
    }),
    R: z.object({
      seededAnswers: z.array(
        z.object({
          id: z.string(),
          suggestedAnswer: z.string(),
          skipRecommended: z.boolean().default(false),
        })
      ),
      followUpQuestions: z
        .array(
          z.object({
            id: z.string().min(1),
            text: z.string().min(1),
            suggestedAnswer: z.string().default(''),
          })
        )
        .max(3),
    }),
    A: z.object({
      seededAnswers: z.array(
        z.object({
          id: z.string(),
          suggestedAnswer: z.string(),
          skipRecommended: z.boolean().default(false),
        })
      ),
      followUpQuestions: z
        .array(
          z.object({
            id: z.string().min(1),
            text: z.string().min(1),
            suggestedAnswer: z.string().default(''),
          })
        )
        .max(3),
    }),
    M: z.object({
      seededAnswers: z.array(
        z.object({
          id: z.string(),
          suggestedAnswer: z.string(),
          skipRecommended: z.boolean().default(false),
        })
      ),
      followUpQuestions: z
        .array(
          z.object({
            id: z.string().min(1),
            text: z.string().min(1),
            suggestedAnswer: z.string().default(''),
          })
        )
        .max(3),
    }),
    E: z.object({
      seededAnswers: z.array(
        z.object({
          id: z.string(),
          suggestedAnswer: z.string(),
          skipRecommended: z.boolean().default(false),
        })
      ),
      followUpQuestions: z
        .array(
          z.object({
            id: z.string().min(1),
            text: z.string().min(1),
            suggestedAnswer: z.string().default(''),
          })
        )
        .max(3),
    }),
  }),
});

export type FrameDraftResponse = z.infer<typeof FrameDraftResponseSchema>;

const seededCatalog = FRAME_ORDER.map((key) => {
  const dim = FRAME_DIMENSIONS[key];
  const qs = dim.seedQuestions.map((q) => `  - ${q.id}: ${q.text}`).join('\n');
  return `${key} (${dim.name}):\n${qs}`;
}).join('\n\n');

export const FRAME_QUESTIONS_SYSTEM_PROMPT = `You are a FRAME AI governance practitioner.
${UNTRUSTED_DATA_INSTRUCTION}

Task: For each of the 5 FRAME dimensions (F, R, A, M, E):
1. Review the seeded checklist questions below. Where the input/facts already provide enough information to draft a provisional answer, provide a concise "suggestedAnswer". If the input does NOT specify it, leave "suggestedAnswer" as "" (do NOT fabricate named individuals or compliance approvals). Set "skipRecommended": true only if clearly not applicable.
2. Propose 1 to 3 idea-specific "followUpQuestions" per dimension tailored to this deployment's risks and fit verdict.

Seeded Questions:
${seededCatalog}

Return JSON matching:
{
  "dimensions": {
    "F": { "seededAnswers": [{ "id": "F-1", "suggestedAnswer": "...", "skipRecommended": false }], "followUpQuestions": [{ "id": "F-ai-1", "text": "...", "suggestedAnswer": "" }] },
    "R": { ... },
    "A": { ... },
    "M": { ... },
    "E": { ... }
  }
}`;

export function buildFrameQuestionsUserPrompt(
  input: z.infer<typeof FrameQuestionsRequestSchema>
): string {
  const contextObj = {
    extractedFacts: input.extractedFacts,
    fitVerdict: input.fitVerdict,
    acceptedRiskTitles: input.acceptedRiskTitles,
  };
  return `Draft FRAME answers and follow-up questions:\n\n${wrapUntrustedData('context', JSON.stringify(contextObj, null, 2))}\n\n${wrapUntrustedData('raw_input', input.rawText.slice(0, 12_000))}`;
}

export const FrameLinkEnum = FrameLinkSchema;
