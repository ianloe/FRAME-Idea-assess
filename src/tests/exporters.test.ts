import { describe, expect, it } from 'vitest';
import { createEmptyAssessment } from '../schema/assessment';
import {
  buildAssessmentPdf,
  buildMarkdownPlan,
  escapeMarkdown,
  singleLine,
} from '../lib/exporters';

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

  it('neutralizes hostile Markdown, HTML tags, links, and newlines in Markdown export', () => {
    expect(singleLine('Line 1\r\nLine 2')).toBe('Line 1 Line 2');
    expect(escapeMarkdown('# Heading\n[link](https://evil.com)<img src=x>`code`')).toContain(
      '\\# Heading'
    );

    const assessment = createEmptyAssessment();
    assessment.meta.title = '# Injected Heading\n<script>alert(1)</script>';
    assessment.meta.author = '[Evil](https://evil.example.com) `tick`';
    assessment.plan.phases = [
      {
        id: 'phase-1',
        name: '- Fake list\nPhase 1',
        objective: '> Quoted injection ![img](https://evil.example.com/p.png)',
        exitGate: 'Sign-off <img src=x onerror=alert(1)>',
        tasks: [
          {
            id: 't-1',
            title: 'Task [click](https://evil.com)',
            description: 'Details with `backticks` and <tag>',
            owner: 'Owner <a href="#">x</a>',
            dependsOn: [],
            effort: 'S',
            frameLink: 'M',
            status: 'todo',
          },
        ],
      },
    ];

    const md = buildMarkdownPlan(assessment);
    expect(md).toContain('\\<script\\>');
    expect(md).toContain('\\<img');
    expect(md).not.toContain('](https://evil.com)');
    expect(md).toContain('\\[Evil\\]\\(https://evil.example.com\\)');
  });
});
