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

export const FitDimensionSchema = z
  .object({
    key: FitDimensionKeySchema,
    label: z.string().min(1).max(200),
    score: z.number().int().min(0).max(4),
    rationale: z.string().max(20_000),
    evidenceQuote: z.string().max(20_000).optional(),
    confidence: z.enum(['low', 'med', 'high']),
  })
  .strict();
export type FitDimension = z.infer<typeof FitDimensionSchema>;

export const FitOverrideSchema = z
  .object({
    dimensionKey: FitDimensionKeySchema,
    originalScore: z.number().int().min(0).max(4),
    overrideScore: z.number().int().min(0).max(4),
    note: z.string().min(1).max(20_000),
    overriddenAt: z.string().max(1_000),
  })
  .strict();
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

export const RiskSchema = z
  .object({
    id: z.string().min(1).max(1_000),
    category: RiskCategorySchema,
    title: z.string().min(1).max(200),
    description: z.string().min(1).max(20_000),
    likelihood: z.number().int().min(1).max(5),
    impact: z.number().int().min(1).max(5),
    rating: z.number().int().min(1).max(25),
    mitigation: z.string().min(1).max(20_000),
    owner: z.string().max(1_000).optional(),
    frameLink: FrameLinkSchema,
    autonomyFlag: z.boolean().default(false),
    sourceCitation: z.string().max(20_000).optional(),
    status: z.enum(['proposed', 'accepted', 'rejected', 'edited']),
  })
  .strict();
export type Risk = z.infer<typeof RiskSchema>;

export const FrameQuestionSchema = z
  .object({
    id: z.string().min(1).max(1_000),
    text: z.string().min(1).max(20_000),
    answer: z.string().max(20_000),
    source: z.enum(['user', 'ai-suggested']),
    status: z.enum(['open', 'answered', 'skipped']),
  })
  .strict();
export type FrameQuestion = z.infer<typeof FrameQuestionSchema>;

export const FrameSectionSchema = z
  .object({
    questions: z.array(FrameQuestionSchema).max(40),
    completeness: z.number().min(0).max(100),
  })
  .strict();
export type FrameSection = z.infer<typeof FrameSectionSchema>;

export const MetricTypeSchema = z.enum([
  'value',
  'quality',
  'safety',
  'cost',
  'oversight',
  'drift',
]);

export const MetricSchema = z
  .object({
    id: z.string().min(1).max(1_000),
    name: z.string().min(1).max(200),
    type: MetricTypeSchema,
    definition: z.string().min(1).max(20_000),
    formula: z.string().max(1_000).optional(),
    target: z.string().min(1).max(1_000),
    frequency: z.string().min(1).max(1_000),
    owner: z.string().max(1_000).optional(),
    frameLink: FrameLinkSchema,
    status: z.enum(['proposed', 'accepted', 'edited', 'rejected']),
  })
  .strict();
export type Metric = z.infer<typeof MetricSchema>;

export const TaskSchema = z
  .object({
    id: z.string().min(1).max(1_000),
    title: z.string().min(1).max(200),
    description: z.string().max(20_000),
    owner: z.string().max(1_000).optional(),
    dependsOn: z.array(z.string().max(1_000)).max(20),
    effort: z.enum(['S', 'M', 'L']),
    frameLink: FrameLinkSchema.optional(),
    status: z.enum(['todo', 'in-progress', 'done']),
  })
  .strict();
export type Task = z.infer<typeof TaskSchema>;

export const PhaseSchema = z
  .object({
    id: z.string().min(1).max(1_000),
    name: z.string().min(1).max(200),
    objective: z.string().max(20_000),
    exitGate: z.string().max(20_000),
    tasks: z.array(TaskSchema).max(40),
  })
  .strict();
export type Phase = z.infer<typeof PhaseSchema>;

export const ExtractedFactsSchema = z
  .object({
    problem: z.string().max(20_000),
    users: z.string().max(20_000),
    process: z.string().max(20_000),
    data: z.string().max(20_000),
    valueHypothesis: z.string().max(20_000),
    constraints: z.array(z.string().max(1_000)).max(40),
    assumptions: z.array(z.string().max(1_000)).max(40),
  })
  .strict();
export type ExtractedFacts = z.infer<typeof ExtractedFactsSchema>;

export const CURRENT_SCHEMA_VERSION = 1 as const;

export const AssessmentSchema = z
  .object({
    schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
    meta: z
      .object({
        title: z.string().max(200),
        createdAt: z.string().max(1_000),
        updatedAt: z.string().max(1_000),
        author: z.string().max(1_000).optional(),
      })
      .strict(),
    input: z
      .object({
        rawText: z.string().max(95_000),
        extractedFacts: ExtractedFactsSchema,
      })
      .strict(),
    fit: z
      .object({
        dimensions: z.array(FitDimensionSchema).max(9),
        verdict: FitVerdictSchema.or(z.literal('')),
        verdictRationale: z.string().max(20_000),
        userOverrides: z.array(FitOverrideSchema).max(40),
      })
      .strict(),
    risks: z.array(RiskSchema).max(40),
    frame: z
      .object({
        F: FrameSectionSchema,
        R: FrameSectionSchema,
        A: FrameSectionSchema,
        M: FrameSectionSchema,
        E: FrameSectionSchema,
      })
      .strict(),
    metrics: z.array(MetricSchema).max(40),
    plan: z
      .object({
        phases: z.array(PhaseSchema).max(12),
      })
      .strict(),
    history: z
      .object({
        stage: StageIdSchema,
        completedStages: z.array(StageIdSchema).max(16),
        staleStages: z.array(StageIdSchema).max(16).default([]),
      })
      .strict(),
  })
  .strict();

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
