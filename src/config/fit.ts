export type FitDimensionKey =
  | 'task_variability'
  | 'multi_step_tools'
  | 'data_readiness'
  | 'error_reversibility'
  | 'decision_stakes'
  | 'oversight_feasibility'
  | 'measurable_outcomes'
  | 'regulatory_exposure'
  | 'integration_readiness';

export type FitVerdict =
  | 'Good fit for agentic AI'
  | 'Assistive AI first'
  | 'Deterministic automation is enough'
  | 'Not ready yet';

export interface FitDimensionDefinition {
  key: FitDimensionKey;
  label: string;
  description: string;
  isBlockerSensitive: boolean;
  rubric: Record<0 | 1 | 2 | 3 | 4, string>;
}

export const FIT_DIMENSIONS: FitDimensionDefinition[] = [
  {
    key: 'task_variability',
    label: 'Task variability & need for judgement',
    description: 'How much unstructured context, ambiguity, or judgement the task requires.',
    isBlockerSensitive: false,
    rubric: {
      0: 'Completely fixed, rule-based inputs and outputs; zero ambiguity.',
      1: 'Mostly predictable variations; simple branching rules cover >90% of cases.',
      2: 'Moderate variability; mixes structured rules with occasional unstructured text or judgement.',
      3: 'High variability across inputs, formats, and edge cases requiring contextual reasoning.',
      4: 'Open-ended, ambiguous problem space where static rules cannot enumerate valid paths.',
    },
  },
  {
    key: 'multi_step_tools',
    label: 'Multi-step, tool-using workflow',
    description: 'Whether the task requires planning across multiple steps and invoking external tools/APIs.',
    isBlockerSensitive: false,
    rubric: {
      0: 'Single-step lookup or static transformation; no tool orchestration needed.',
      1: 'Linear 2-step pipeline with fixed call order.',
      2: '2–3 conditional steps; could use limited tool calls or retrieval.',
      3: 'Dynamic multi-step workflow where next tool/action depends on intermediate results.',
      4: 'Complex, adaptive orchestration across multiple systems, tools, and verification loops.',
    },
  },
  {
    key: 'data_readiness',
    label: 'Data availability & quality',
    description: 'Whether required data is accessible, clean, structured/indexed, and legally usable.',
    isBlockerSensitive: true,
    rubric: {
      0: 'Required data does not exist, is inaccessible, or is legally unusable.',
      1: 'Data is fragmented across silos, unindexed, or has severe quality/staleness issues.',
      2: 'Data exists but needs moderate cleaning, permissions setup, or retrieval indexing.',
      3: 'Data is mostly accessible, reasonably clean, and documented for integration.',
      4: 'High-quality, well-governed, API-accessible data with clear lineage and freshness.',
    },
  },
  {
    key: 'error_reversibility',
    label: 'Error reversibility & blast radius',
    description: 'Higher score means errors are easier to reverse and have a smaller blast radius.',
    isBlockerSensitive: true,
    rubric: {
      0: 'Irreversible external/financial/physical harm from a single mistake.',
      1: 'Hard to reverse; impacts external customers, finances, or production systems broadly.',
      2: 'Partially reversible with manual cleanup; bounded to internal or draft states.',
      3: 'Easily reversible (drafts, staged changes, undoable internal actions) with small blast radius.',
      4: 'Fully reversible, sandboxed, or read-only/advisory with negligible blast radius.',
    },
  },
  {
    key: 'decision_stakes',
    label: 'Stakes of decisions',
    description: 'Higher score means lower stakes (safer for autonomous/agentic operation).',
    isBlockerSensitive: false,
    rubric: {
      0: 'Life, safety, legal liability, or major financial/regulatory decisions.',
      1: 'High-stakes customer commitments, pricing, credit, HR, or clinical/legal advice.',
      2: 'Medium-stakes operational decisions affecting internal workflows or non-critical comms.',
      3: 'Low-stakes triage, summarisation, routing, or internal productivity assistance.',
      4: 'Minimal stakes; informational or exploratory outputs with no binding consequence.',
    },
  },
  {
    key: 'oversight_feasibility',
    label: 'Human oversight feasibility',
    description: 'How practical it is for humans to inspect, confirm, and intervene in the workflow.',
    isBlockerSensitive: true,
    rubric: {
      0: 'No human oversight possible; operates unmonitored at high speed or scale.',
      1: 'Oversight is impractical due to volume, latency, or lack of inspectable audit trail.',
      2: 'Sampling-based post-hoc review is feasible, though real-time approval adds friction.',
      3: 'Clear human-in-the-loop checkpoints, audit logs, and escalation paths are practical.',
      4: 'Seamless human oversight with pre-action confirmation, clear explanations, and instant override.',
    },
  },
  {
    key: 'measurable_outcomes',
    label: 'Measurable outcomes',
    description: 'Whether success can be measured against a pre-deployment baseline.',
    isBlockerSensitive: true,
    rubric: {
      0: 'No clear success criteria or baseline; value is purely speculative.',
      1: 'Vague qualitative goals only; no way to establish a baseline or track outcomes.',
      2: 'Activity metrics exist, but outcome metrics and baselines need definition.',
      3: 'Clear operational outcome metrics with an achievable pre-deployment baseline.',
      4: 'Well-defined, quantifiable outcome metrics, existing baseline, and clear attribution.',
    },
  },
  {
    key: 'regulatory_exposure',
    label: 'Regulatory & compliance exposure',
    description: 'Higher score means lower regulatory/compliance exposure.',
    isBlockerSensitive: true,
    rubric: {
      0: 'Prohibited or severely restricted domain without statutory/regulatory clearance.',
      1: 'Heavy regulated domain (e.g., MAS/PDPC sensitive, healthcare, credit) with strict audit mandates.',
      2: 'Moderate compliance requirements (PII handling, sector guidelines) manageable with controls.',
      3: 'Low regulatory exposure; standard enterprise data-protection and security hygiene.',
      4: 'Minimal regulatory exposure; non-sensitive internal data and low-risk operations.',
    },
  },
  {
    key: 'integration_readiness',
    label: 'Integration readiness',
    description: 'Availability of APIs, authentication, sandboxes, and technical enforcement hooks.',
    isBlockerSensitive: false,
    rubric: {
      0: 'Target systems have no APIs or automation interfaces; purely manual/legacy UI.',
      1: 'Fragile legacy integrations, no sandbox, or no programmatic access controls.',
      2: 'Partial APIs exist; requires middleware or custom connectors to integrate safely.',
      3: 'Modern APIs and staging/sandbox environments available for controlled integration.',
      4: 'Clean, well-documented APIs with fine-grained RBAC, webhooks, and sandbox testing.',
    },
  },
];

export const FIT_THRESHOLDS = {
  maxScore: 36,
  goodFitMinTotal: 26,
  notReadyMaxTotal: 13,
  minAgenticVariability: 2,
  minAgenticMultiStep: 2,
  deterministicMaxVariability: 1,
  deterministicMaxMultiStep: 1,
  minBlockerCountForNotReady: 2,
} as const;

export interface ScoredFitDimension {
  key: FitDimensionKey;
  label: string;
  score: number;
}

export interface ComputedVerdict {
  verdict: FitVerdict;
  totalScore: number;
  maxScore: number;
  blockingDimensions: string[];
  rationale: string;
}

/**
 * Deterministic verdict computation from 9 dimension scores (0-4 each).
 * Every call with identical scores produces the exact same verdict and rationale.
 */
export function computeFitVerdict(dimensions: ScoredFitDimension[]): ComputedVerdict {
  const byKey = new Map<FitDimensionKey, ScoredFitDimension>();
  for (const d of dimensions) {
    byKey.set(d.key, d);
  }

  const totalScore = dimensions.reduce((sum, d) => sum + d.score, 0);
  const maxScore = FIT_THRESHOLDS.maxScore;

  const zeroDimensions = dimensions.filter((d) => d.score === 0).map((d) => d.label);
  const lowBlockerSensitive = FIT_DIMENSIONS.filter((def) => def.isBlockerSensitive)
    .filter((def) => (byKey.get(def.key)?.score ?? 0) <= 1)
    .map((def) => def.label);

  const blockingDimensions = Array.from(new Set([...zeroDimensions, ...lowBlockerSensitive]));

  if (
    zeroDimensions.length > 0 ||
    lowBlockerSensitive.length >= FIT_THRESHOLDS.minBlockerCountForNotReady ||
    totalScore <= FIT_THRESHOLDS.notReadyMaxTotal
  ) {
    return {
      verdict: 'Not ready yet',
      totalScore,
      maxScore,
      blockingDimensions,
      rationale:
        blockingDimensions.length > 0
          ? `Blocked by critical gaps in: ${blockingDimensions.join('; ')}. Address these prerequisites before deploying AI.`
          : `Total readiness score (${totalScore}/${maxScore}) is below the minimum threshold (${FIT_THRESHOLDS.notReadyMaxTotal + 1}).`,
    };
  }

  const variabilityScore = byKey.get('task_variability')?.score ?? 0;
  const multiStepScore = byKey.get('multi_step_tools')?.score ?? 0;

  if (
    variabilityScore <= FIT_THRESHOLDS.deterministicMaxVariability &&
    multiStepScore <= FIT_THRESHOLDS.deterministicMaxMultiStep
  ) {
    return {
      verdict: 'Deterministic automation is enough',
      totalScore,
      maxScore,
      blockingDimensions: [],
      rationale: `Low task variability (${variabilityScore}/4) and low multi-step tool complexity (${multiStepScore}/4) indicate standard rules, scripts, or workflow automation will be simpler, cheaper, and more reliable than agentic AI.`,
    };
  }

  const allBlockerSensitiveReady = FIT_DIMENSIONS.filter((def) => def.isBlockerSensitive).every(
    (def) => (byKey.get(def.key)?.score ?? 0) >= 2
  );

  if (
    totalScore >= FIT_THRESHOLDS.goodFitMinTotal &&
    variabilityScore >= FIT_THRESHOLDS.minAgenticVariability &&
    multiStepScore >= FIT_THRESHOLDS.minAgenticMultiStep &&
    allBlockerSensitiveReady
  ) {
    return {
      verdict: 'Good fit for agentic AI',
      totalScore,
      maxScore,
      blockingDimensions: [],
      rationale: `Strong overall fit (${totalScore}/${maxScore}) with genuine task variability (${variabilityScore}/4), multi-step tool needs (${multiStepScore}/4), and no blocking readiness or safety gaps.`,
    };
  }

  const cautionAreas = dimensions.filter((d) => d.score <= 2).map((d) => d.label);
  return {
    verdict: 'Assistive AI first',
    totalScore,
    maxScore,
    blockingDimensions: lowBlockerSensitive,
    rationale:
      cautionAreas.length > 0
        ? `Viable AI use case (${totalScore}/${maxScore}), but start in assistive/copilot mode with human confirmation before granting autonomy. Strengthen: ${cautionAreas.slice(0, 3).join('; ')}.`
        : `Viable AI use case (${totalScore}/${maxScore}); start with human-in-the-loop assistive workflows and graduate to autonomy after 30/90-day FRAME reviews.`,
  };
}
