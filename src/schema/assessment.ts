import { z } from 'zod';
import { FRAME_DIMENSIONS, FRAME_ORDER, type FrameDimensionKey } from '../config/frame';
import { FIT_DIMENSIONS } from '../config/fit';

export const STAGE_ORDER = [
  'start',
  'extract',
  'fit',
  'risks',
  'frame',
  'metrics',
  'plan',
  'summary',
] as const;

export const StageIdSchema = z.enum(STAGE_ORDER);
export type StageId = z.infer<typeof StageIdSchema>;

export const FrameLinkSchema = z.enum(['F', 'R', 'A', 'M', 'E']);

export const FitDimensionKeySchema = z.enum([
  'task_variability',
  'multi_step_tools',
  'data_readiness',
  'error_reversibility',
  'decision_stakes',
  'oversight_feasibility',
  'measurable_outcomes',
  'regulatory_exposure',
  'integration_readiness',
]);

export const FitVerdictSchema = z.enum([
  'Good fit for agentic AI',
  'Assistive AI first',
  'Deterministic automation is enough',
  'Not ready yet',
]);

export const FitDimensionSchema = z.object({
  key: FitDimensionKeySchema,
  label: z.string().min(1),
  score: z.number().int().min(0).max(4),
  rationale: z.string(),
  evidenceQuote: z.string().optional(),
  confidence: z.enum(['low', 'med', 'high']),
});
export type FitDimension = z.infer<typeof FitDimensionSchema>;

export const FitOverrideSchema = z.object({
  dimensionKey: FitDimensionKeySchema,
  originalScore: z.number().int().min(0).max(4),
  overrideScore: z.number().int().min(0).max(4),
  note: z.string().min(1),
  overriddenAt: z.string(),
});
export type FitOverride = z.infer<typeof FitOverrideSchema>;

export const RiskCategorySchema = z.enum([
  'Security and prompt injection',
  'Data privacy',
  'Accuracy and hallucination',
  'Bias and fairness',
  'Accountability and oversight',
  'Regulatory',
  'Operational resilience',
  'Third party and model dependency',
  'Cost overrun',
  'Change management',
]);

export const RiskSchema = z.object({
  id: z.string().min(1),
  category: RiskCategorySchema,
  title: z.string().min(1),
  description: z.string().min(1),
  likelihood: z.number().int().min(1).max(5),
  impact: z.number().int().min(1).max(5),
  rating: z.number().int().min(1).max(25),
  mitigation: z.string().min(1),
  owner: z.string().optional(),
  frameLink: FrameLinkSchema,
  autonomyFlag: z.boolean().default(false),
  sourceCitation: z.string().optional(),
  status: z.enum(['proposed', 'accepted', 'rejected', 'edited']),
});
export type Risk = z.infer<typeof RiskSchema>;

export const FrameQuestionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  answer: z.string(),
  source: z.enum(['user', 'ai-suggested']),
  status: z.enum(['open', 'answered', 'skipped']),
});
export type FrameQuestion = z.infer<typeof FrameQuestionSchema>;

export const FrameSectionSchema = z.object({
  questions: z.array(FrameQuestionSchema),
  completeness: z.number().min(0).max(100),
});
export type FrameSection = z.infer<typeof FrameSectionSchema>;

export const MetricTypeSchema = z.enum([
  'value',
  'quality',
  'safety',
  'cost',
  'oversight',
  'drift',
]);

export const MetricSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: MetricTypeSchema,
  definition: z.string().min(1),
  formula: z.string().optional(),
  target: z.string().min(1),
  frequency: z.string().min(1),
  owner: z.string().optional(),
  frameLink: FrameLinkSchema,
  status: z.enum(['proposed', 'accepted', 'edited', 'rejected']),
});
export type Metric = z.infer<typeof MetricSchema>;

export const TaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  owner: z.string().optional(),
  dependsOn: z.array(z.string()),
  effort: z.enum(['S', 'M', 'L']),
  frameLink: FrameLinkSchema.optional(),
  status: z.enum(['todo', 'in-progress', 'done']),
});
export type Task = z.infer<typeof TaskSchema>;

export const PhaseSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  objective: z.string(),
  exitGate: z.string(),
  tasks: z.array(TaskSchema),
});
export type Phase = z.infer<typeof PhaseSchema>;

export const ExtractedFactsSchema = z.object({
  problem: z.string(),
  users: z.string(),
  process: z.string(),
  data: z.string(),
  valueHypothesis: z.string(),
  constraints: z.array(z.string()),
  assumptions: z.array(z.string()),
});
export type ExtractedFacts = z.infer<typeof ExtractedFactsSchema>;

export const CURRENT_SCHEMA_VERSION = 1 as const;

export const AssessmentSchema = z.object({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  meta: z.object({
    title: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
    author: z.string().optional(),
  }),
  input: z.object({
    rawText: z.string(),
    extractedFacts: ExtractedFactsSchema,
  }),
  fit: z.object({
    dimensions: z.array(FitDimensionSchema),
    verdict: FitVerdictSchema.or(z.literal('')),
    verdictRationale: z.string(),
    userOverrides: z.array(FitOverrideSchema),
  }),
  risks: z.array(RiskSchema),
  frame: z.object({
    F: FrameSectionSchema,
    R: FrameSectionSchema,
    A: FrameSectionSchema,
    M: FrameSectionSchema,
    E: FrameSectionSchema,
  }),
  metrics: z.array(MetricSchema),
  plan: z.object({
    phases: z.array(PhaseSchema),
  }),
  history: z.object({
    stage: StageIdSchema,
    completedStages: z.array(StageIdSchema),
    staleStages: z.array(StageIdSchema).default([]),
  }),
});

export type Assessment = z.infer<typeof AssessmentSchema>;

export function computeRiskRating(likelihood: number, impact: number): number {
  return likelihood * impact;
}

export function computeSectionCompleteness(questions: FrameQuestion[]): number {
  if (questions.length === 0) return 0;
  const resolved = questions.filter((q) => q.status === 'answered' || q.status === 'skipped').length;
  return Math.round((resolved / questions.length) * 100);
}

function buildSeededFrameSection(key: FrameDimensionKey): FrameSection {
  const cfg = FRAME_DIMENSIONS[key];
  return {
    questions: cfg.seedQuestions.map((sq) => ({
      id: sq.id,
      text: sq.text,
      answer: '',
      source: 'user',
      status: 'open',
    })),
    completeness: 0,
  };
}

export function createEmptyAssessment(): Assessment {
  const now = new Date().toISOString();
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    meta: {
      title: 'Untitled Assessment',
      createdAt: now,
      updatedAt: now,
      author: '',
    },
    input: {
      rawText: '',
      extractedFacts: {
        problem: '',
        users: '',
        process: '',
        data: '',
        valueHypothesis: '',
        constraints: [],
        assumptions: [],
      },
    },
    fit: {
      dimensions: FIT_DIMENSIONS.map((d) => ({
        key: d.key,
        label: d.label,
        score: 0,
        rationale: '',
        evidenceQuote: '',
        confidence: 'low',
      })),
      verdict: '',
      verdictRationale: '',
      userOverrides: [],
    },
    risks: [],
    frame: FRAME_ORDER.reduce(
      (acc, key) => {
        acc[key] = buildSeededFrameSection(key);
        return acc;
      },
      {} as Assessment['frame']
    ),
    metrics: [],
    plan: {
      phases: [],
    },
    history: {
      stage: 'start',
      completedStages: [],
      staleStages: [],
    },
  };
}

export class AssessmentMigrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AssessmentMigrationError';
  }
}

/**
 * Migrates older assessment payloads (e.g. schemaVersion 0 or omitted) to v1
 * and validates strictly against AssessmentSchema.
 */
export function migrateAssessment(raw: unknown): Assessment {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new AssessmentMigrationError('Invalid file: expected a JSON object.');
  }

  const record = { ...(raw as Record<string, unknown>) };
  const version = record.schemaVersion;

  if (version === undefined || version === 0) {
    // Migrate v0/unversioned draft to v1
    record.schemaVersion = CURRENT_SCHEMA_VERSION;
    if (typeof record.history === 'object' && record.history !== null) {
      const hist = { ...(record.history as Record<string, unknown>) };
      if (!Array.isArray(hist.staleStages)) {
        hist.staleStages = [];
      }
      record.history = hist;
    }
    if (Array.isArray(record.risks)) {
      record.risks = record.risks.map((r) => {
        if (typeof r === 'object' && r !== null) {
          const risk = { ...(r as Record<string, unknown>) };
          if (typeof risk.autonomyFlag !== 'boolean') {
            risk.autonomyFlag = risk.frameLink === 'A';
          }
          return risk;
        }
        return r;
      });
    }
  } else if (version !== CURRENT_SCHEMA_VERSION) {
    throw new AssessmentMigrationError(
      `Unsupported schemaVersion "${String(version)}". This app supports schemaVersion ${CURRENT_SCHEMA_VERSION}.`
    );
  }

  const parsed = AssessmentSchema.safeParse(record);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const path = firstIssue?.path.join('.') || 'root';
    throw new AssessmentMigrationError(
      `Invalid assessment file at "${path}": ${firstIssue?.message ?? 'Schema validation failed.'}`
    );
  }

  return parsed.data;
}
