import { useState } from 'react';
import { Assessment } from '../schema/assessment';
import { FRAME_DIMENSIONS, FRAME_ORDER } from '../config/frame';
import { computeFitVerdict } from '../config/fit';
import {
  buildMarkdownPlan,
  downloadAssessmentPdf,
  downloadMarkdownPlan,
} from '../lib/exporters';

interface SummaryStageProps {
  assessment: Assessment;
  onSaveJson: () => void;
  onPrev: () => void;
}

export function SummaryStage({ assessment, onSaveJson, onPrev }: SummaryStageProps) {
  const [copied, setCopied] = useState(false);

  const computed = computeFitVerdict(assessment.fit.dimensions);
  const verdict = assessment.fit.verdict || computed.verdict;
  const activeRisks = assessment.risks.filter((r) => r.status !== 'rejected');
  const criticalOrHigh = activeRisks.filter((r) => r.rating >= 10);
  const activeMetrics = assessment.metrics.filter((m) => m.status !== 'rejected');
  const overallFrame = Math.round(
    FRAME_ORDER.reduce((sum, key) => sum + assessment.frame[key].completeness, 0) /
      FRAME_ORDER.length
  );

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdownPlan(assessment));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      downloadMarkdownPlan(assessment);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-blue-700">
              One-Page Executive Summary
            </span>
            <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
              {assessment.meta.title || 'Untitled Assessment'}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Updated {assessment.meta.updatedAt.slice(0, 10)}
              {assessment.meta.author ? ` · Author: ${assessment.meta.author}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadAssessmentPdf(assessment)}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
            >
              Export A4 PDF
            </button>
            <button
              type="button"
              onClick={onSaveJson}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold"
            >
              Export JSON
            </button>
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-medium"
            >
              {copied ? 'Copied Markdown!' : 'Copy Plan (Markdown)'}
            </button>
            <button
              type="button"
              onClick={() => downloadMarkdownPlan(assessment)}
              className="px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-medium"
            >
              Download .md
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-xs font-semibold text-slate-500 uppercase">Agentic Fit</span>
            <p className="text-base font-bold text-slate-900 mt-1">{verdict}</p>
            <p className="text-xs text-slate-600 mt-0.5">
              Score: {computed.totalScore}/{computed.maxScore}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              FRAME Completeness
            </span>
            <p className="text-base font-bold text-slate-900 mt-1">{overallFrame}%</p>
            <p className="text-xs text-slate-600 mt-0.5">
              {FRAME_ORDER.map((k) => `${k}:${assessment.frame[k].completeness}%`).join(' · ')}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-xs font-semibold text-slate-500 uppercase">Active Risks</span>
            <p className="text-base font-bold text-slate-900 mt-1">{activeRisks.length}</p>
            <p className="text-xs text-slate-600 mt-0.5">
              {criticalOrHigh.length} High/Critical (&ge; 10)
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-xs font-semibold text-slate-500 uppercase">
              Metrics &amp; Phases
            </span>
            <p className="text-base font-bold text-slate-900 mt-1">
              {activeMetrics.length} metrics · {assessment.plan.phases.length} phases
            </p>
            <p className="text-xs text-slate-600 mt-0.5">Ready for governance sign-off</p>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6 text-sm">
          <div className="space-y-3">
            <h2 className="font-bold text-slate-900">Problem &amp; Value Hypothesis</h2>
            <p className="text-slate-700">
              {assessment.input.extractedFacts.problem || 'Not specified.'}
            </p>
            <p className="text-slate-700">
              <strong>Expected outcome:</strong>{' '}
              {assessment.input.extractedFacts.valueHypothesis || 'Not specified.'}
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="font-bold text-slate-900">Top Risks &amp; Blocking Factors</h2>
            {computed.blockingDimensions.length > 0 && (
              <p className="text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                Blocking dimensions: {computed.blockingDimensions.join(', ')}
              </p>
            )}
            <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
              {activeRisks
                .slice()
                .sort((a, b) => b.rating - a.rating)
                .slice(0, 5)
                .map((r) => (
                  <li key={r.id}>
                    <strong>[{r.rating}]</strong> {r.title} ({FRAME_DIMENSIONS[r.frameLink].name})
                  </li>
                ))}
              {activeRisks.length === 0 && <li>No risks recorded.</li>}
            </ul>
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={onPrev}
            className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            &larr; Back to Action Plan
          </button>
          <span className="text-xs text-slate-500">
            Remember to download your JSON file to save your work.
          </span>
        </div>
      </section>
    </div>
  );
}
