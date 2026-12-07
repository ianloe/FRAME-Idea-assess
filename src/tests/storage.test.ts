import { describe, expect, it } from 'vitest';
import { buildAssessmentFilename, parseAssessmentJsonString, slugifyTitle } from '../lib/storage';
import { createEmptyAssessment } from '../schema/assessment';

describe('Storage helpers', () => {
  it('formats save filename as frame-assessment-<slug>-<YYYY-MM-DD>.json', () => {
    const date = new Date('2026-12-07T06:00:00Z');
    expect(buildAssessmentFilename('Claims Triage Agent!', date)).toBe(
      'frame-assessment-claims-triage-agent-2026-12-07.json'
    );
    expect(slugifyTitle('   ')).toBe('untitled');
  });

  it('round-trips assessment JSON string cleanly', () => {
    const original = createEmptyAssessment();
    original.meta.title = 'Invoice Matching Copilot';
    original.history.stage = 'risks';
    const json = JSON.stringify(original);
    const restored = parseAssessmentJsonString(json);
    expect(restored).toEqual(original);
  });

  it('rejects invalid JSON strings', () => {
    expect(() => parseAssessmentJsonString('{bad json')).toThrow('not valid JSON');
  });
});
