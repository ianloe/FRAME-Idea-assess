import { describe, expect, it } from 'vitest';
import { createEmptyAssessment } from '../schema/assessment';
import { buildAssessmentPdf, buildMarkdownPlan } from '../lib/exporters';

describe('Exporters (PDF & Markdown)', () => {
  it('generates valid A4 PDF bytes with assessment content', () => {
    const assessment = createEmptyAssessment();
    assessment.meta.title = 'Claims Triage Agent';
    assessment.input.extractedFacts.problem = 'Manual triage takes 4 hours.';
    const doc = buildAssessmentPdf(assessment);
    const bytes = new Uint8Array(doc.output('arraybuffer'));
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    expect(header).toBe('%PDF-');
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(4);
  });

  it('generates Markdown plan with phases and tasks', () => {
    const assessment = createEmptyAssessment();
    assessment.meta.title = 'Claims Triage Agent';
    assessment.plan.phases = [
      {
        id: 'phase-1',
        name: 'Phase 1: Discovery',
        objective: 'Establish baseline',
        exitGate: 'Business Owner sign-off',
        tasks: [
          {
            id: 't-1',
            title: 'Measure baseline',
            description: 'Collect 30 days of triage times',
            dependsOn: [],
            effort: 'S',
            frameLink: 'M',
            status: 'todo',
          },
        ],
      },
    ];
    const md = buildMarkdownPlan(assessment);
    expect(md).toContain('# Claims Triage Agent — FRAME Action Plan');
    expect(md).toContain('Phase 1: Discovery');
    expect(md).toContain('Measure baseline');
  });
});
