import { describe, expect, it } from 'vitest';
import { computeRiskRating, computeSectionCompleteness } from '../schema/assessment';

describe('Risk & FRAME helpers', () => {
  it('computes risk rating as likelihood * impact', () => {
    expect(computeRiskRating(1, 1)).toBe(1);
    expect(computeRiskRating(3, 4)).toBe(12);
    expect(computeRiskRating(5, 5)).toBe(25);
  });

  it('computes FRAME section completeness from answered and skipped questions', () => {
    expect(computeSectionCompleteness([])).toBe(0);
    expect(
      computeSectionCompleteness([
        { id: '1', text: 'Q1', answer: 'Yes', source: 'user', status: 'answered' },
        { id: '2', text: 'Q2', answer: '', source: 'user', status: 'skipped' },
        { id: '3', text: 'Q3', answer: 'Draft', source: 'ai-suggested', status: 'open' },
        { id: '4', text: 'Q4', answer: '', source: 'user', status: 'open' },
      ])
    ).toBe(50);
  });
});
