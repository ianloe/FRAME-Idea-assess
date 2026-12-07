import { FIT_DIMENSIONS, FIT_THRESHOLDS } from '../config/fit';

interface RubricPageProps {
  onBack: () => void;
}

export function RubricPage({ onBack }: RubricPageProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">How Agentic Fit Scoring Works</h1>
          <p className="text-sm text-slate-600 mt-1">
            The model proposes evidence and 0–4 scores, but the final verdict is computed
            deterministically in code using the thresholds below.
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
        >
          Back to Assessment
        </button>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Deterministic Verdict Rules</h2>
        <ul className="space-y-2 text-sm text-slate-700 list-disc pl-5">
          <li>
            <strong>Not ready yet:</strong> Any dimension scores <code>0</code>, OR{' '}
            <code>{FIT_THRESHOLDS.minBlockerCountForNotReady}+</code> blocker-sensitive dimensions
            (Data readiness, Error reversibility, Oversight feasibility, Measurable outcomes,
            Regulatory exposure) score <code>&le; 1</code>, OR total score is{' '}
            <code>&le; {FIT_THRESHOLDS.notReadyMaxTotal}/{FIT_THRESHOLDS.maxScore}</code>.
          </li>
          <li>
            <strong>Deterministic automation is enough:</strong> Task variability{' '}
            <code>&le; {FIT_THRESHOLDS.deterministicMaxVariability}</code> AND Multi-step tool use{' '}
            <code>&le; {FIT_THRESHOLDS.deterministicMaxMultiStep}</code> (with no blocking
            readiness failure).
          </li>
          <li>
            <strong>Good fit for agentic AI:</strong> Total score{' '}
            <code>&ge; {FIT_THRESHOLDS.goodFitMinTotal}/{FIT_THRESHOLDS.maxScore}</code>, Task
            variability <code>&ge; {FIT_THRESHOLDS.minAgenticVariability}</code>, Multi-step tool
            use <code>&ge; {FIT_THRESHOLDS.minAgenticMultiStep}</code>, and all blocker-sensitive
            dimensions <code>&ge; 2</code>.
          </li>
          <li>
            <strong>Assistive AI first:</strong> All other viable use cases — deploy in
            copilot/human-confirmed mode before granting autonomous authority.
          </li>
        </ul>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">
          The 9 Scoring Dimensions (0–4 Scale)
        </h2>
        <div className="grid gap-4">
          {FIT_DIMENSIONS.map((dim, idx) => (
            <article
              key={dim.key}
              className="bg-white border border-slate-200 rounded-xl p-4 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-900">
                  {idx + 1}. {dim.label}
                </h3>
                {dim.isBlockerSensitive && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-medium">
                    Blocker-sensitive
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-600">{dim.description}</p>
              <dl className="grid sm:grid-cols-5 gap-2 pt-2 text-xs">
                {([0, 1, 2, 3, 4] as const).map((score) => (
                  <div key={score} className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                    <dt className="font-bold text-slate-900 mb-1">Score {score}</dt>
                    <dd className="text-slate-700">{dim.rubric[score]}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
