import { useState } from 'react';
import { ExtractedFacts } from '../schema/assessment';
import { StageBanner } from '../components/StageBanner';

interface ExtractStageProps {
  facts: ExtractedFacts;
  isStale: boolean;
  isLoading: boolean;
  error: string | null;
  onUpdateFacts: (next: ExtractedFacts) => void;
  onRegenerate: () => void;
  onCancel: () => void;
  onPrev: () => void;
  onAnalyzeFit: () => void;
}

function StringListEditor({
  label,
  items,
  placeholder,
  onChange,
}: {
  label: string;
  items: string[];
  placeholder: string;
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState('');

  const addItem = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onChange([...items, trimmed]);
    setDraft('');
  };

  return (
    <div className="space-y-2">
      <span className="block text-sm font-medium text-slate-700">{label}</span>
      {items.length === 0 ? (
        <p className="text-xs text-slate-500">None listed yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-center gap-2">
              <input
                type="text"
                value={item}
                aria-label={`${label} item ${idx + 1}`}
                onChange={(e) => {
                  const copy = [...items];
                  copy[idx] = e.target.value;
                  onChange(copy);
                }}
                className="flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                className="px-2 py-1 text-xs text-rose-700 hover:bg-rose-50 rounded"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addItem();
            }
          }}
          placeholder={placeholder}
          className="flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
        />
        <button
          type="button"
          onClick={addItem}
          className="px-3 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800"
        >
          Add
        </button>
      </div>
    </div>
  );
}

export function ExtractStage({
  facts,
  isStale,
  isLoading,
  error,
  onUpdateFacts,
  onRegenerate,
  onCancel,
  onPrev,
  onAnalyzeFit,
}: ExtractStageProps) {
  const updateField = (key: keyof ExtractedFacts, value: string) => {
    onUpdateFacts({ ...facts, [key]: value });
  };

  return (
    <div className="space-y-5">
      <StageBanner
        isStale={isStale}
        isLoading={isLoading}
        error={error}
        onRegenerate={onRegenerate}
        onCancel={onCancel}
        regenerateLabel="Re-extract from input"
      />

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Confirm Extracted Facts</h1>
          <p className="text-sm text-slate-600 mt-1">
            Review and correct these facts before running the Agentic Fit and Risk analyses.
          </p>
        </div>

        <div className="grid gap-4">
          {(
            [
              ['problem', 'Problem & gap'],
              ['users', 'Target users & populations'],
              ['process', 'Current process & AI intervention'],
              ['data', 'Data sources & availability'],
              ['valueHypothesis', 'Expected operational outcome (value hypothesis)'],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label htmlFor={`fact-${key}`} className="block text-sm font-medium text-slate-700 mb-1">
                {label}
              </label>
              <textarea
                id={`fact-${key}`}
                rows={2}
                value={facts[key]}
                onChange={(e) => updateField(key, e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600"
              />
            </div>
          ))}
        </div>

        <div className="grid md:grid-cols-2 gap-6 pt-2">
          <StringListEditor
            label="Constraints"
            items={facts.constraints}
            placeholder="Add a constraint..."
            onChange={(constraints) => onUpdateFacts({ ...facts, constraints })}
          />
          <StringListEditor
            label="Assumptions"
            items={facts.assumptions}
            placeholder="Add an assumption..."
            onChange={(assumptions) => onUpdateFacts({ ...facts, assumptions })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={onPrev}
            className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            &larr; Back to Start
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onAnalyzeFit}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold"
          >
            {isLoading ? 'Scoring Fit...' : 'Assess Agentic Fit →'}
          </button>
        </div>
      </section>
    </div>
  );
}
