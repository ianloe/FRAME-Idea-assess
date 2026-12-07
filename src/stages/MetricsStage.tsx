import { useState } from 'react';
import { Metric, MetricTypeSchema } from '../schema/assessment';
import { StageBanner } from '../components/StageBanner';

interface MetricsStageProps {
  metrics: Metric[];
  isStale: boolean;
  isLoading: boolean;
  error: string | null;
  onUpdateMetrics: (next: Metric[]) => void;
  onGenerateMetrics: () => void;
  onCancel: () => void;
  onPrev: () => void;
  onNext: () => void;
}

const METRIC_TYPES = MetricTypeSchema.options;

const TYPE_LABELS: Record<Metric['type'], { title: string; subtitle: string }> = {
  value: { title: 'Value & Adoption', subtitle: 'Operational outcomes & intended-user adoption' },
  quality: { title: 'Quality & Accuracy', subtitle: 'Output precision, recall, and correctness' },
  safety: { title: 'Safety & Boundaries', subtitle: 'Authority tier adherence & harmful output prevention' },
  cost: { title: 'Cost & Efficiency', subtitle: 'Inference cost, latency, and unit economics' },
  oversight: { title: 'Human Oversight', subtitle: 'Review turnaround, override rates, and escalation SLAs' },
  drift: { title: 'Drift & Decay', subtitle: 'Input distribution shift and longitudinal performance' },
};

export function MetricsStage({
  metrics,
  isStale,
  isLoading,
  error,
  onUpdateMetrics,
  onGenerateMetrics,
  onCancel,
  onPrev,
  onNext,
}: MetricsStageProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [draft, setDraft] = useState({
    name: '',
    type: 'value' as Metric['type'],
    definition: '',
    formula: '',
    target: '',
    frequency: 'Monthly',
    owner: '',
    frameLink: 'M' as Metric['frameLink'],
  });

  const handleRegenerate = () => {
    const hasEdits = metrics.some((m) => m.status === 'accepted' || m.status === 'edited');
    if (
      hasEdits &&
      !window.confirm('Regenerating will replace existing metrics, including your edits. Continue?')
    ) {
      return;
    }
    onGenerateMetrics();
  };

  const updateOne = (id: string, patch: Partial<Metric>) => {
    onUpdateMetrics(metrics.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const addCustomMetric = () => {
    if (!draft.name.trim() || !draft.target.trim()) return;
    const item: Metric = {
      id: `metric-user-${Date.now()}`,
      name: draft.name.trim(),
      type: draft.type,
      definition: draft.definition.trim() || draft.name.trim(),
      formula: draft.formula.trim() || undefined,
      target: draft.target.trim(),
      frequency: draft.frequency.trim() || 'Monthly',
      owner: draft.owner.trim() || undefined,
      frameLink: draft.frameLink,
      status: 'accepted',
    };
    onUpdateMetrics([...metrics, item]);
    setShowAdd(false);
    setDraft({
      name: '',
      type: 'value',
      definition: '',
      formula: '',
      target: '',
      frequency: 'Monthly',
      owner: '',
      frameLink: 'M',
    });
  };

  return (
    <div className="space-y-5">
      <StageBanner
        isStale={isStale}
        isLoading={isLoading}
        error={error}
        onRegenerate={handleRegenerate}
        onCancel={onCancel}
        regenerateLabel="Regenerate Metrics"
      />

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Outcome &amp; Governance Metrics</h1>
            <p className="text-sm text-slate-600 mt-1">
              Grouped by metric type. Edit targets, formulas, and owners before generating your
              action plan.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              {showAdd ? 'Close Add Form' : '+ Add Metric'}
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={handleRegenerate}
              className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              {metrics.length === 0 ? 'Propose Metrics' : 'Regenerate Metrics'}
            </button>
          </div>
        </div>

        {showAdd && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Add Custom Metric</h2>
            <div className="grid sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Metric name (required)"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm bg-white"
              />
              <select
                value={draft.type}
                onChange={(e) => setDraft({ ...draft, type: e.target.value as Metric['type'] })}
                aria-label="Metric type"
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm bg-white"
              >
                {METRIC_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABELS[t].title}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Target (required, e.g. < 2%)"
                value={draft.target}
                onChange={(e) => setDraft({ ...draft, target: e.target.value })}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm bg-white"
              />
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Definition"
                value={draft.definition}
                onChange={(e) => setDraft({ ...draft, definition: e.target.value })}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm bg-white sm:col-span-2"
              />
              <input
                type="text"
                placeholder="Owner (e.g. Business Owner)"
                value={draft.owner}
                onChange={(e) => setDraft({ ...draft, owner: e.target.value })}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm bg-white"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!draft.name.trim() || !draft.target.trim()}
                onClick={addCustomMetric}
                className="px-3 py-1.5 rounded-md bg-blue-600 text-white text-xs font-semibold disabled:opacity-50"
              >
                Save Metric
              </button>
            </div>
          </div>
        )}

        {metrics.length === 0 ? (
          <div className="text-center py-8 bg-slate-50 border border-dashed border-slate-300 rounded-xl">
            <p className="text-sm text-slate-600">
              No metrics proposed yet. Click <strong>Propose Metrics</strong> above to generate a
              balanced FRAME metric set.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {METRIC_TYPES.map((type) => {
              const group = metrics.filter((m) => m.type === type);
              if (group.length === 0) return null;
              return (
                <div key={type} className="space-y-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {TYPE_LABELS[type].title} ({group.length})
                    </h2>
                    <p className="text-xs text-slate-500">{TYPE_LABELS[type].subtitle}</p>
                  </div>

                  <div className="grid gap-3">
                    {group.map((m) => (
                      <article
                        key={m.id}
                        className={`border rounded-xl p-4 space-y-3 ${
                          m.status === 'rejected'
                            ? 'bg-slate-50 border-slate-200 opacity-60'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <input
                            type="text"
                            value={m.name}
                            aria-label="Metric name"
                            onChange={(e) =>
                              updateOne(m.id, { name: e.target.value, status: 'edited' })
                            }
                            className="font-semibold text-sm text-slate-900 border-b border-transparent hover:border-slate-300 focus:border-blue-600 focus:outline-none flex-1 min-w-[200px]"
                          />
                          <div className="flex items-center gap-2 text-xs">
                            <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-slate-700">
                              FRAME: {m.frameLink}
                            </span>
                            <span className="capitalize text-slate-600">{m.status}</span>
                            <button
                              type="button"
                              onClick={() => updateOne(m.id, { status: 'accepted' })}
                              className="text-emerald-700 font-semibold hover:underline"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => updateOne(m.id, { status: 'rejected' })}
                              className="text-rose-700 font-semibold hover:underline"
                            >
                              Reject
                            </button>
                          </div>
                        </div>

                        <textarea
                          rows={2}
                          value={m.definition}
                          aria-label={`Definition for ${m.name}`}
                          onChange={(e) =>
                            updateOne(m.id, { definition: e.target.value, status: 'edited' })
                          }
                          className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700"
                        />

                        <div className="grid sm:grid-cols-3 gap-3 text-xs">
                          <div>
                            <label className="block font-medium text-slate-600 mb-1">Target</label>
                            <input
                              type="text"
                              value={m.target}
                              onChange={(e) =>
                                updateOne(m.id, { target: e.target.value, status: 'edited' })
                              }
                              className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                            />
                          </div>
                          <div>
                            <label className="block font-medium text-slate-600 mb-1">
                              Frequency
                            </label>
                            <input
                              type="text"
                              value={m.frequency}
                              onChange={(e) =>
                                updateOne(m.id, { frequency: e.target.value, status: 'edited' })
                              }
                              className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                            />
                          </div>
                          <div>
                            <label className="block font-medium text-slate-600 mb-1">Owner</label>
                            <input
                              type="text"
                              value={m.owner ?? ''}
                              placeholder="Assign owner..."
                              onChange={(e) =>
                                updateOne(m.id, { owner: e.target.value, status: 'edited' })
                              }
                              className="w-full rounded border border-slate-300 px-2.5 py-1.5"
                            />
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={onPrev}
            className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            &larr; Back to FRAME Questions
          </button>
          <button
            type="button"
            onClick={onNext}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
          >
            Continue to Action Plan &rarr;
          </button>
        </div>
      </section>
    </div>
  );
}
