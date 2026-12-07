import { describe, expect, it } from 'vitest';
import { FIT_DIMENSIONS, FitDimensionKey, computeFitVerdict } from '../config/fit';

function makeScores(overrides: Partial<Record<FitDimensionKey, number>> = {}, defaultScore = 3) {
  return FIT_DIMENSIONS.map((d) => ({
    key: d.key,
    label: d.label,
    score: overrides[d.key] ?? defaultScore,
  }));
}

describe('Deterministic Agentic Fit scoring', () => {
  it('returns identical verdict and rationale for identical scores', () => {
    const dims = makeScores({ task_variability: 3, multi_step_tools: 3 });
    const first = computeFitVerdict(dims);
    const second = computeFitVerdict(dims);
    expect(first).toEqual(second);
    expect(first.verdict).toBe('Good fit for agentic AI');
    expect(first.totalScore).toBe(27);
  });

  it('returns "Not ready yet" and names blocking dimensions when any dimension is 0', () => {
    const dims = makeScores({ data_readiness: 0 }, 4);
    const res = computeFitVerdict(dims);
    expect(res.verdict).toBe('Not ready yet');
    expect(res.blockingDimensions).toContain('Data availability & quality');
  });

  it('returns "Deterministic automation is enough" when variability and multi-step are <= 1', () => {
    const dims = makeScores({ task_variability: 1, multi_step_tools: 1 }, 3);
    const res = computeFitVerdict(dims);
    expect(res.verdict).toBe('Deterministic automation is enough');
  });

  it('returns "Assistive AI first" when viable but below agentic threshold', () => {
    const dims = makeScores({ task_variability: 3, multi_step_tools: 2, decision_stakes: 1 }, 2);
    const res = computeFitVerdict(dims);
    expect(res.verdict).toBe('Assistive AI first');
  });
});
