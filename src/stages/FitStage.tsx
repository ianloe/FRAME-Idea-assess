import { useState } from 'react';
import { FIT_DIMENSIONS, FitDimensionKey, computeFitVerdict } from '../config/fit';
import { FitDimension, FitOverride } from '../schema/assessment';
import { RadarChart } from '../components/RadarChart';
import { StageBanner } from '../components/StageBanner';

interface FitStageProps {
  dimensions: FitDimension[];
  verdict: string;
  verdictRationale: string;
  userOverrides: FitOverride[];
  isStale: boolean;
  isLoading: boolean;
  error: string | null;
  onOverrideScore: (key: FitDimensionKey, newScore: number, note: string) => void;
  onRegenerate: () => void;
  onCancel: () => void;
  onOpenRubric: () => void;
  onPrev: () => void;
  onNext: () => void;
}

const VERDICT_STYLES: Record<string, string> = {
  'Good fit for agentic AI': 'bg-emerald-100 text-emerald-900 border-emerald-300',
  'Assistive AI first': 'bg-blue-100 text-blue-900 border-blue-300',
  'Deterministic automation is enough': 'bg-amber-100 text-amber-900 border-amber-300',
  'Not ready yet': 'bg-rose-100 text-rose-900 border-rose-300',
};

export function FitStage({
  dimensions,
  verdict,
  verdictRationale,
  userOverrides,
  isStale,
  isLoading,
  error,
  onOverrideScore,
  onRegenerate,
  onCancel,
  onOpenRubric,
  onPrev,
  onNext,
}: FitStageProps) {
  const [editingKey, setEditingKey] = useState<FitDimensionKey | null>(null);
  const [draftScore, setDraftScore] = useState<number>(2);
  const [draftNote, setDraftNote] = useState<string>('');

  const computed = computeFitVerdict(dimensions);
  const activeVerdict = verdict || computed.verdict;
  const activeRationale = verdictRationale || computed.rationale;

  const startOverride = (dim: FitDimension) => {
    setEditingKey(dim.key);
    setDraftScore(dim.score);
    setDraftNote('');
  };

  const saveOverride = (key: FitDimensionKey) => {
    if (!draftNote.trim()) return;
    onOverrideScore(key, draftScore, draftNote.trim());
    setEditingKey(null);
    setDraftNote('');
  };

  return (
    <div className="space-y-5">
      <StageBanner
        isStale={isStale}
        isLoading={isLoading}
        error={error}
        onRegenerate={onRegenerate}
        onCancel={onCancel}
        regenerateLabel="Re-run Fit Analysis"
      />

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Agentic AI Fit Assessment</h1>
            <p className="text-sm text-slate-600 mt-1">
              Scores are grounded in input evidence; the verdict is computed deterministically in
              code.{' '}
              <button
                type="button"
                onClick={onOpenRubric}
                className="underline font-medium text-blue-700 hover:text-blue-900"
              >
                How scoring works
              </button>
            </p>
          </div>

          {!verdict && (
            <button
              type="button"
              disabled={isLoading}
              onClick={onRegenerate}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              Run Fit Analysis
            </button>
          )}
        </div>

        <div className="grid lg:grid-cols-5 gap-6 items-center">
          <div className="lg:col-span-2 flex justify-center">
            <RadarChart dimensions={dimensions} />
          </div>

          <div className="lg:col-span-3 space-y-4">
            <div
              className={`p-4 rounded-xl border ${
                VERDICT_STYLES[activeVerdict] ?? 'bg-slate-100 text-slate-900 border-slate-300'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs uppercase tracking-wider font-bold">
                  Deterministic Verdict
                </span>
                <span className="text-sm font-bold">
                  {computed.totalScore} / {computed.maxScore}
                </span>
              </div>
              <h2 className="text-lg font-bold mt-1">{activeVerdict || 'Not scored yet'}</h2>
              <p className="text-sm mt-1">{activeRationale}</p>
              {computed.blockingDimensions.length > 0 && (
                <p className="text-xs mt-2 font-semibold">
                  Blocking dimensions: {computed.blockingDimensions.join(', ')}
                </p>
              )}
            </div>

            {userOverrides.length > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-700">
                <strong>User overrides ({userOverrides.length}):</strong>{' '}
                {userOverrides.map((o) => `${o.dimensionKey}: ${o.originalScore}→${o.overrideScore}`).join(', ')}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Dimension Breakdown</h2>
          <div className="grid gap-3">
            {dimensions.map((dim) => {
              const def = FIT_DIMENSIONS.find((d) => d.key === dim.key);
              const isEditing = editingKey === dim.key;
              return (
                <article
                  key={dim.key}
                  className="border border-slate-200 rounded-xl p-4 space-y-2 bg-slate-50/50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-900 text-sm">{dim.label}</h3>
                      {def && <p className="text-xs text-slate-500">{def.description}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-medium">
                        Confidence: {dim.confidence}
                      </span>
                      <span className="text-sm font-bold px-2.5 py-0.5 rounded-md bg-slate-900 text-white">
                        {dim.score} / 4
                      </span>
                      <button
                        type="button"
                        onClick={() => startOverride(dim)}
                        className="text-xs font-medium text-blue-700 underline hover:text-blue-900"
                      >
                        Override
                      </button>
                    </div>
                  </div>

                  {dim.rationale && <p className="text-sm text-slate-700">{dim.rationale}</p>}
                  {dim.evidenceQuote && (
                    <blockquote className="text-xs italic text-slate-600 border-l-2 border-slate-300 pl-3">
                      &ldquo;{dim.evidenceQuote}&rdquo;
                    </blockquote>
                  )}

                  {isEditing && (
                    <div className="mt-2 p-3 bg-white border border-blue-200 rounded-lg space-y-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <label htmlFor={`override-score-${dim.key}`} className="text-xs font-semibold">
                          New score (0–4):
                        </label>
                        <select
                          id={`override-score-${dim.key}`}
                          value={draftScore}
                          onChange={(e) => setDraftScore(Number(e.target.value))}
                          className="rounded border border-slate-300 px-2 py-1 text-xs"
                        >
                          {[0, 1, 2, 3, 4].map((n) => (
                            <option key={n} value={n}>
                              {n} — {def?.rubric[n as 0 | 1 | 2 | 3 | 4]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="text"
                        value={draftNote}
                        onChange={(e) => setDraftNote(e.target.value)}
                        placeholder="Reason for overriding this score (required)..."
                        className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <div className="flex gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => setEditingKey(null)}
                          className="px-2.5 py-1 text-xs rounded border border-slate-300"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={!draftNote.trim()}
                          onClick={() => saveOverride(dim.key)}
                          className="px-2.5 py-1 text-xs rounded bg-blue-600 text-white font-semibold disabled:opacity-50"
                        >
                          Save override
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={onPrev}
            className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            &larr; Back to Extract
          </button>
          <button
            type="button"
            onClick={onNext}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
          >
            Continue to Risks &rarr;
          </button>
        </div>
      </section>
    </div>
  );
}
