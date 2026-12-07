import { jsPDF } from 'jspdf';
import { Assessment } from '../schema/assessment';
import { FRAME_DIMENSIONS, FRAME_ORDER } from '../config/frame';
import { computeFitVerdict } from '../config/fit';
import { slugifyTitle } from './storage';

export function singleLine(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

export function escapeMarkdown(value: string): string {
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/([`<>\[\]()])/g, '\\$1')
    .replace(/^(\s*)(#{1,6}|[-*+>]|\d+\.)(\s)/gm, '$1\\$2$3');
  return escaped;
}

export function buildMarkdownPlan(assessment: Assessment): string {
  const lines: string[] = [];
  const title = escapeMarkdown(singleLine(assessment.meta.title || 'Untitled Assessment'));
  const author = escapeMarkdown(singleLine(assessment.meta.author || 'Unassigned'));
  const computed = computeFitVerdict(assessment.fit.dimensions);
  const verdict = escapeMarkdown(singleLine(assessment.fit.verdict || computed.verdict));

  lines.push(`# ${title} — FRAME Action Plan`);
  lines.push('');
  lines.push(`- **Author:** ${author}`);
  lines.push(`- **Updated:** ${escapeMarkdown(singleLine(assessment.meta.updatedAt.slice(0, 10)))}`);
  lines.push(`- **Agentic Fit Verdict:** ${verdict} (${computed.totalScore}/${computed.maxScore})`);
  if (computed.blockingDimensions.length > 0) {
    lines.push(
      `- **Blocking Dimensions:** ${computed.blockingDimensions.map((d) => escapeMarkdown(singleLine(d))).join(', ')}`
    );
  }
  lines.push('');

  lines.push('## Action Plan');
  if (assessment.plan.phases.length === 0) {
    lines.push('_No phases generated yet._');
  } else {
    for (const phase of assessment.plan.phases) {
      lines.push(`### ${escapeMarkdown(singleLine(phase.name))}`);
      lines.push(`**Objective:** ${escapeMarkdown(singleLine(phase.objective))}`);
      lines.push(`**Exit Gate:** ${escapeMarkdown(singleLine(phase.exitGate))}`);
      lines.push('');
      for (const t of phase.tasks) {
        const box = t.status === 'done' ? '[x]' : '[ ]';
        const meta = [
          `Effort: ${escapeMarkdown(singleLine(t.effort))}`,
          t.frameLink ? `FRAME: ${escapeMarkdown(singleLine(t.frameLink))}` : null,
          t.owner ? `Owner: ${escapeMarkdown(singleLine(t.owner))}` : null,
        ]
          .filter(Boolean)
          .join(' | ');
        lines.push(
          `- ${box} **${escapeMarkdown(singleLine(t.title))}** (${meta}) — ${escapeMarkdown(singleLine(t.description))}`
        );
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function downloadMarkdownPlan(assessment: Assessment): void {
  const md = buildMarkdownPlan(assessment);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `frame-plan-${slugifyTitle(assessment.meta.title)}-${dateStr}.md`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildAssessmentPdf(assessment: Assessment): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  const title = assessment.meta.title || 'Untitled Assessment';
  const dateStr = assessment.meta.updatedAt.slice(0, 10);
  const computed = computeFitVerdict(assessment.fit.dimensions);
  const verdict = assessment.fit.verdict || computed.verdict;

  let y = margin;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 20) {
      doc.addPage();
      y = margin;
    }
  };

  const addHeading = (text: string) => {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(text, margin, y);
    y += 2.5;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;
  };

  const addWrappedText = (text: string, fontSize = 10, bold = false, indent = 0) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(30, 41, 59);
    const lines = doc.splitTextToSize(text || '—', contentWidth - indent) as string[];
    for (const line of lines) {
      ensureSpace(5.5);
      doc.text(line, margin + indent, y);
      y += fontSize * 0.45 + 1.2;
    }
  };

  // 1. Cover Page
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 65, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('FRAME Idea Assessment Report', margin, 28);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'normal');
  doc.text(title, margin, 40);
  doc.setFontSize(10);
  doc.text(
    `Date: ${dateStr}${assessment.meta.author ? `  |  Author: ${assessment.meta.author}` : ''}`,
    margin,
    52
  );

  y = 82;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Agentic Fit Verdict', margin, y);
  y += 6;
  doc.setFontSize(16);
  doc.setTextColor(37, 99, 235);
  doc.text(`${verdict} (${computed.totalScore}/${computed.maxScore})`, margin, y);
  y += 7;
  addWrappedText(assessment.fit.verdictRationale || computed.rationale, 10);
  if (computed.blockingDimensions.length > 0) {
    addWrappedText(`Blocking dimensions: ${computed.blockingDimensions.join(', ')}`, 10, true);
  }

  y += 6;
  const overallFrame = Math.round(
    FRAME_ORDER.reduce((sum, k) => sum + assessment.frame[k].completeness, 0) / FRAME_ORDER.length
  );
  addWrappedText(`Overall FRAME Governance Completeness: ${overallFrame}%`, 11, true);
  const activeRisks = assessment.risks.filter((r) => r.status !== 'rejected');
  addWrappedText(
    `Active Risks: ${activeRisks.length}  |  Metrics: ${assessment.metrics.filter((m) => m.status !== 'rejected').length}  |  Plan Phases: ${assessment.plan.phases.length}`,
    10
  );

  // 2. Executive Summary
  doc.addPage();
  y = margin;
  addHeading('1. Executive Summary & Confirmed Facts');
  const facts = assessment.input.extractedFacts;
  const factRows: Array<[string, string]> = [
    ['Problem', facts.problem],
    ['Target Users', facts.users],
    ['Process & AI Role', facts.process],
    ['Data Sources', facts.data],
    ['Value Hypothesis', facts.valueHypothesis],
    ['Constraints', facts.constraints.join('; ') || 'None specified'],
  ];
  for (const [label, val] of factRows) {
    addWrappedText(`${label}:`, 10, true);
    addWrappedText(val || 'Not specified', 9.5, false, 4);
    y += 1.5;
  }

  // 3. Fit Radar & Dimension Breakdown
  y += 4;
  addHeading('2. Agentic Fit Radar & Scores');
  ensureSpace(78);
  const radarCx = margin + 45;
  const radarCy = y + 36;
  const radarR = 28;
  const dims = assessment.fit.dimensions;
  const count = dims.length || 9;

  // Draw radar grid
  doc.setDrawColor(203, 213, 225);
  for (const lvl of [1, 2, 3, 4]) {
    const r = (lvl / 4) * radarR;
    for (let i = 0; i < count; i += 1) {
      const a1 = (Math.PI * 2 * i) / count - Math.PI / 2;
      const a2 = (Math.PI * 2 * ((i + 1) % count)) / count - Math.PI / 2;
      doc.line(
        radarCx + r * Math.cos(a1),
        radarCy + r * Math.sin(a1),
        radarCx + r * Math.cos(a2),
        radarCy + r * Math.sin(a2)
      );
    }
  }
  // Draw score polygon
  doc.setDrawColor(37, 99, 235);
  doc.setLineWidth(0.7);
  for (let i = 0; i < count; i += 1) {
    const d1 = dims[i];
    const d2 = dims[(i + 1) % count];
    const a1 = (Math.PI * 2 * i) / count - Math.PI / 2;
    const a2 = (Math.PI * 2 * ((i + 1) % count)) / count - Math.PI / 2;
    const r1 = ((d1?.score ?? 0) / 4) * radarR;
    const r2 = ((d2?.score ?? 0) / 4) * radarR;
    doc.line(
      radarCx + r1 * Math.cos(a1),
      radarCy + r1 * Math.sin(a1),
      radarCx + r2 * Math.cos(a2),
      radarCy + r2 * Math.sin(a2)
    );
  }
  doc.setLineWidth(0.2);

  // Dimension list beside radar
  let listY = y + 6;
  doc.setFontSize(8.5);
  for (const d of dims) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`${d.label}: ${d.score}/4 (${d.confidence})`, margin + 92, listY);
    listY += 6.5;
  }
  y = Math.max(y + 76, listY + 4);

  for (const d of dims) {
    addWrappedText(`${d.label} (${d.score}/4): ${d.rationale || 'No rationale'}`, 9);
  }

  // 4. Risk Heat Map & Register
  doc.addPage();
  y = margin;
  addHeading('3. Risk Heat Map & Register');
  ensureSpace(58);
  const cellSize = 10;
  const hmX = margin + 12;
  const hmY = y;
  for (let row = 0; row < 5; row += 1) {
    const lik = 5 - row;
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(`L${lik}`, margin, hmY + row * cellSize + 6.5);
    for (let col = 0; col < 5; col += 1) {
      const imp = col + 1;
      const rating = lik * imp;
      const cnt = activeRisks.filter((r) => r.likelihood === lik && r.impact === imp).length;
      if (rating >= 15) doc.setFillColor(254, 205, 211);
      else if (rating >= 10) doc.setFillColor(254, 215, 170);
      else if (rating >= 5) doc.setFillColor(254, 243, 199);
      else doc.setFillColor(209, 250, 229);
      doc.rect(hmX + col * cellSize, hmY + row * cellSize, cellSize, cellSize, 'FD');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(
        cnt > 0 ? `${rating}(${cnt})` : String(rating),
        hmX + col * cellSize + 1.5,
        hmY + row * cellSize + 6.2
      );
    }
  }
  y = hmY + 58;

  for (const r of activeRisks) {
    addWrappedText(
      `[${r.rating} | L${r.likelihood}xI${r.impact} | ${r.frameLink}${r.autonomyFlag ? ' | Autonomy' : ''}] ${r.title} (${r.category})`,
      9.5,
      true
    );
    addWrappedText(`Mitigation: ${r.mitigation}${r.owner ? ` (Owner: ${r.owner})` : ''}`, 9, false, 4);
    y += 1.5;
  }

  // 5. FRAME Completeness & Answers
  doc.addPage();
  y = margin;
  addHeading('4. FRAME Governance Completeness & Answers');
  for (const key of FRAME_ORDER) {
    const cfg = FRAME_DIMENSIONS[key];
    const sec = assessment.frame[key];
    addWrappedText(`${key} — ${cfg.name} (${sec.completeness}% complete)`, 11, true);
    for (const q of sec.questions.filter((item) => item.status !== 'open')) {
      addWrappedText(`Q: ${q.text}`, 9, true, 3);
      addWrappedText(
        q.status === 'skipped' ? 'Status: Skipped (N/A)' : `A: ${q.answer}`,
        9,
        false,
        5
      );
    }
    y += 2;
  }

  // 6. Metrics
  addHeading('5. Outcome & Governance Metrics');
  const activeMetrics = assessment.metrics.filter((m) => m.status !== 'rejected');
  if (activeMetrics.length === 0) {
    addWrappedText('No metrics defined yet.', 9.5);
  } else {
    for (const m of activeMetrics) {
      addWrappedText(`[${m.type.toUpperCase()} | FRAME: ${m.frameLink}] ${m.name}`, 9.5, true);
      addWrappedText(
        `Target: ${m.target} | Frequency: ${m.frequency}${m.owner ? ` | Owner: ${m.owner}` : ''}`,
        9,
        false,
        4
      );
    }
  }

  // 7. Action Plan
  y += 3;
  addHeading('6. Phased Action Plan');
  if (assessment.plan.phases.length === 0) {
    addWrappedText('No action plan generated yet.', 9.5);
  } else {
    for (const phase of assessment.plan.phases) {
      addWrappedText(phase.name, 10.5, true);
      addWrappedText(`Objective: ${phase.objective} | Exit Gate: ${phase.exitGate}`, 9, false, 3);
      for (const t of phase.tasks) {
        addWrappedText(
          `• [${t.status}] ${t.title} (${t.effort}${t.frameLink ? `, ${t.frameLink}` : ''}${t.owner ? `, ${t.owner}` : ''})`,
          8.8,
          false,
          5
        );
      }
      y += 2;
    }
  }

  // 8. Appendix: Assumptions & Unanswered Questions
  addHeading('7. Appendix: Assumptions & Unanswered FRAME Questions');
  addWrappedText('Assumptions:', 10, true);
  if (facts.assumptions.length === 0) {
    addWrappedText('None listed.', 9, false, 4);
  } else {
    for (const a of facts.assumptions) {
      addWrappedText(`• ${a}`, 9, false, 4);
    }
  }

  y += 2;
  addWrappedText('Unanswered FRAME Questions:', 10, true);
  let openCount = 0;
  for (const key of FRAME_ORDER) {
    for (const q of assessment.frame[key].questions.filter((item) => item.status === 'open')) {
      openCount += 1;
      addWrappedText(`• [${key}] ${q.text}`, 9, false, 4);
    }
  }
  if (openCount === 0) {
    addWrappedText('All FRAME questions have been answered or skipped.', 9, false, 4);
  }

  // Footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`${title}  |  ${dateStr}`, margin, pageHeight - 9);
    doc.text(
      `Generated with FRAME Idea Assessor  ·  Page ${p} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 9,
      { align: 'right' }
    );
  }

  return doc;
}

export function downloadAssessmentPdf(assessment: Assessment): void {
  const doc = buildAssessmentPdf(assessment);
  const dateStr = new Date().toISOString().slice(0, 10);
  doc.save(`frame-report-${slugifyTitle(assessment.meta.title)}-${dateStr}.pdf`);
}
