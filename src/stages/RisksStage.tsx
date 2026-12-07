import { useMemo, useState } from 'react';
import { Risk, RiskCategorySchema } from '../schema/assessment';
import { RiskHeatMap } from '../components/RiskHeatMap';
import { StageBanner } from '../components/StageBanner';

interface RisksStageProps {
  risks: Risk[];
  isStale: boolean;
  isLoading: boolean;
  error: string | null;
  onUpdateRisks: (next: Risk[]) => void;
  onGenerateRisks: () => void;
  onCancel: () => void;
  onPrev: () => void;
  onNext: () => void;
}

type SortField = 'rating' | 'likelihood' | 'impact' | 'category' | 'frameLink' | 'status';

const CATEGORIES = RiskCategorySchema.options;

export function RisksStage({
  risks,
  isStale,
  isLoading,
  error,
  onUpdateRisks,
  onGenerateRisks,
  onCancel,
  onPrev,
  onNext,
}: RisksStageProps) {
  const [selectedCell, setSelectedCell] = useState<{ likelihood: number; impact: number } | null>(
    null
  );
  const [sortField, setSortField] = useState<SortField>('rating');
  const [sortAsc, setSortAsc] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [newRisk, setNewRisk] = useState({
    title: '',
    category: CATEGORIES[0] as Risk['category'],
    description: '',
    likelihood: 3,
    impact: 3,
    mitigation: '',
    owner: '',
    frameLink: 'A' as Risk['frameLink'],
    autonomyFlag: false,
  });

  const handleRegenerateClick = () => {
    const hasEdits = risks.some((r) => r.status === 'accepted' || r.status === 'edited');
    if (
      hasEdits &&
      !window.confirm('Regenerating will replace existing risks, including your edits. Continue?')
    ) {
      return;
    }
    onGenerateRisks();
  };

  const sortedAndFiltered = useMemo(() => {
    const filtered = selectedCell
      ? risks.filter(
          (r) =>
            r.status !== 'rejected' &&
            r.likelihood === selectedCell.likelihood &&
            r.impact === selectedCell.impact
        )
      : risks;

    return [...filtered].sort((a, b) => {
      const av = a[sortField];
      const bv = b[sortField];
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortAsc ? av - bv : bv - av;
      }
      return sortAsc
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [risks, selectedCell, sortField, sortAsc]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((v) => !v);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const updateOne = (id: string, patch: Partial<Risk>) => {
    onUpdateRisks(
      risks.map((r) => {
        if (r.id !== id) return r;
        const nextLik = patch.likelihood ?? r.likelihood;
        const nextImp = patch.impact ?? r.impact;
        return {
          ...r,
          ...patch,
          rating: nextLik * nextImp,
        };
      })
    );
  };

  const addCustomRisk = () => {
    if (!newRisk.title.trim() || !newRisk.mitigation.trim()) return;
    const item: Risk = {
      id: `risk-user-${Date.now()}`,
      category: newRisk.category,
      title: newRisk.title.trim(),
      description: newRisk.description.trim() || newRisk.title.trim(),
      likelihood: newRisk.likelihood,
      impact: newRisk.impact,
      rating: newRisk.likelihood * newRisk.impact,
      mitigation: newRisk.mitigation.trim(),
      owner: newRisk.owner.trim() || undefined,
      frameLink: newRisk.autonomyFlag ? 'A' : newRisk.frameLink,
      autonomyFlag: newRisk.autonomyFlag || newRisk.frameLink === 'A',
      sourceCitation: 'Added by user',
      status: 'accepted',
    };
    onUpdateRisks([item, ...risks]);
    setShowAddForm(false);
    setNewRisk({
      title: '',
      category: CATEGORIES[0],
      description: '',
      likelihood: 3,
      impact: 3,
      mitigation: '',
      owner: '',
      frameLink: 'A',
      autonomyFlag: false,
    });
  };

  return (
    <div className="space-y-5">
      <StageBanner
        isStale={isStale}
        isLoading={isLoading}
        error={error}
        onRegenerate={handleRegenerateClick}
        onCancel={onCancel}
        regenerateLabel="Regenerate Risks"
      />

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Risk Register &amp; Heat Map</h1>
            <p className="text-sm text-slate-600 mt-1">
              Review 8–15 idea-specific risks (including MAS/PDPC, ISO/IEC 42001, and NIST AI RMF
              considerations). Accept, edit, reject, or add your own.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              {showAddForm ? 'Close Add Form' : '+ Add Risk'}
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={handleRegenerateClick}
              className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              {risks.length === 0 ? 'Generate Risks' : 'Regenerate Risks'}
            </button>
          </div>
        </div>

        {showAddForm && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Add Custom Risk</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Risk title (required)"
                value={newRisk.title}
                onChange={(e) => setNewRisk({ ...newRisk, title: e.target.value })}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm bg-white"
              />
              <select
                value={newRisk.category}
                onChange={(e) =>
                  setNewRisk({ ...newRisk, category: e.target.value as Risk['category'] })
                }
                aria-label="Risk category"
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm bg-white"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              placeholder="Risk description"
              value={newRisk.description}
              onChange={(e) => setNewRisk({ ...newRisk, description: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm bg-white"
            />
            <textarea
              rows={2}
              placeholder="Concrete mitigation (required)"
              value={newRisk.mitigation}
              onChange={(e) => setNewRisk({ ...newRisk, mitigation: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm bg-white"
            />
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-1.5">
                Likelihood:
                <select
                  value={newRisk.likelihood}
                  onChange={(e) => setNewRisk({ ...newRisk, likelihood: Number(e.target.value) })}
                  className="rounded border border-slate-300 px-2 py-1 bg-white"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1.5">
                Impact:
                <select
                  value={newRisk.impact}
                  onChange={(e) => setNewRisk({ ...newRisk, impact: Number(e.target.value) })}
                  className="rounded border border-slate-300 px-2 py-1 bg-white"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1.5">
                FRAME Link:
                <select
                  value={newRisk.frameLink}
                  onChange={(e) =>
                    setNewRisk({ ...newRisk, frameLink: e.target.value as Risk['frameLink'] })
                  }
                  className="rounded border border-slate-300 px-2 py-1 bg-white"
                >
                  {(['F', 'R', 'A', 'M', 'E'] as const).map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={newRisk.autonomyFlag}
                  onChange={(e) => setNewRisk({ ...newRisk, autonomyFlag: e.target.checked })}
                />
                Arises from autonomy (links to Authority)
              </label>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!newRisk.title.trim() || !newRisk.mitigation.trim()}
                onClick={addCustomRisk}
                className="px-3 py-1.5 rounded-md bg-blue-600 text-white text-xs font-semibold disabled:opacity-50"
              >
                Save Risk
              </button>
            </div>
          </div>
        )}

        {risks.length === 0 ? (
          <div className="text-center py-8 bg-slate-50 border border-dashed border-slate-300 rounded-xl">
            <p className="text-sm text-slate-600">
              No risks generated yet. Click <strong>Generate Risks</strong> above to analyze your
              idea.
            </p>
          </div>
        ) : (
          <>
            <RiskHeatMap
              risks={risks}
              selectedCell={selectedCell}
              onSelectCell={setSelectedCell}
            />

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-sm">
                <caption className="sr-only">Sortable risk register</caption>
                <thead className="bg-slate-100 text-xs text-slate-700 uppercase">
                  <tr>
                    <th scope="col" className="p-3">
                      <button type="button" onClick={() => toggleSort('rating')} className="font-bold">
                        Rating {sortField === 'rating' ? (sortAsc ? '↑' : '↓') : ''}
                      </button>
                    </th>
                    <th scope="col" className="p-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('category')}
                        className="font-bold"
                      >
                        Risk &amp; Category {sortField === 'category' ? (sortAsc ? '↑' : '↓') : ''}
                      </button>
                    </th>
                    <th scope="col" className="p-3">
                      Mitigation &amp; Owner
                    </th>
                    <th scope="col" className="p-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('frameLink')}
                        className="font-bold"
                      >
                        FRAME {sortField === 'frameLink' ? (sortAsc ? '↑' : '↓') : ''}
                      </button>
                    </th>
                    <th scope="col" className="p-3">
                      <button type="button" onClick={() => toggleSort('status')} className="font-bold">
                        Status {sortField === 'status' ? (sortAsc ? '↑' : '↓') : ''}
                      </button>
                    </th>
                    <th scope="col" className="p-3">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {sortedAndFiltered.map((risk) => {
                    const isEditing = editingId === risk.id;
                    const bandText =
                      risk.rating >= 15
                        ? 'Critical'
                        : risk.rating >= 10
                          ? 'High'
                          : risk.rating >= 5
                            ? 'Medium'
                            : 'Low';

                    return (
                      <tr
                        key={risk.id}
                        className={risk.status === 'rejected' ? 'bg-slate-50 opacity-60' : 'bg-white'}
                      >
                        <td className="p-3 align-top whitespace-nowrap">
                          <span className="inline-block font-bold text-slate-900">
                            {risk.rating} ({bandText})
                          </span>
                          <span className="block text-xs text-slate-500">
                            L{risk.likelihood} &times; I{risk.impact}
                          </span>
                        </td>
                        <td className="p-3 align-top max-w-sm space-y-1">
                          {isEditing ? (
                            <div className="space-y-2">
                              <input
                                type="text"
                                value={risk.title}
                                onChange={(e) =>
                                  updateOne(risk.id, { title: e.target.value, status: 'edited' })
                                }
                                className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                              />
                              <textarea
                                rows={2}
                                value={risk.description}
                                onChange={(e) =>
                                  updateOne(risk.id, {
                                    description: e.target.value,
                                    status: 'edited',
                                  })
                                }
                                className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                              />
                              <div className="flex gap-2 text-xs">
                                <label>
                                  L:
                                  <select
                                    value={risk.likelihood}
                                    onChange={(e) =>
                                      updateOne(risk.id, {
                                        likelihood: Number(e.target.value),
                                        status: 'edited',
                                      })
                                    }
                                    className="ml-1 border rounded px-1"
                                  >
                                    {[1, 2, 3, 4, 5].map((n) => (
                                      <option key={n} value={n}>
                                        {n}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <label>
                                  I:
                                  <select
                                    value={risk.impact}
                                    onChange={(e) =>
                                      updateOne(risk.id, {
                                        impact: Number(e.target.value),
                                        status: 'edited',
                                      })
                                    }
                                    className="ml-1 border rounded px-1"
                                  >
                                    {[1, 2, 3, 4, 5].map((n) => (
                                      <option key={n} value={n}>
                                        {n}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="font-semibold text-slate-900">{risk.title}</div>
                              <div className="text-xs text-slate-500">{risk.category}</div>
                              <p className="text-xs text-slate-700">{risk.description}</p>
                              {risk.sourceCitation && (
                                <p className="text-[11px] italic text-slate-500">
                                  {risk.sourceCitation}
                                </p>
                              )}
                            </>
                          )}
                        </td>
                        <td className="p-3 align-top max-w-xs space-y-1">
                          {isEditing ? (
                            <div className="space-y-1.5">
                              <textarea
                                rows={2}
                                value={risk.mitigation}
                                onChange={(e) =>
                                  updateOne(risk.id, {
                                    mitigation: e.target.value,
                                    status: 'edited',
                                  })
                                }
                                className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                              />
                              <input
                                type="text"
                                placeholder="Owner"
                                value={risk.owner ?? ''}
                                onChange={(e) =>
                                  updateOne(risk.id, { owner: e.target.value, status: 'edited' })
                                }
                                className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                              />
                            </div>
                          ) : (
                            <>
                              <p className="text-xs text-slate-700">{risk.mitigation}</p>
                              {risk.owner && (
                                <p className="text-[11px] text-slate-500">Owner: {risk.owner}</p>
                              )}
                            </>
                          )}
                        </td>
                        <td className="p-3 align-top whitespace-nowrap">
                          <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-xs font-bold">
                            {risk.frameLink}
                          </span>
                          {risk.autonomyFlag && (
                            <span className="block mt-1 text-[10px] font-semibold text-purple-900 bg-purple-100 px-1.5 py-0.5 rounded">
                              Autonomy risk
                            </span>
                          )}
                        </td>
                        <td className="p-3 align-top whitespace-nowrap">
                          <span className="text-xs font-medium capitalize text-slate-700">
                            {risk.status}
                          </span>
                        </td>
                        <td className="p-3 align-top whitespace-nowrap">
                          <div className="flex flex-col gap-1 text-xs">
                            <button
                              type="button"
                              onClick={() => updateOne(risk.id, { status: 'accepted' })}
                              className="text-emerald-700 hover:underline text-left font-medium"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(isEditing ? null : risk.id)}
                              className="text-blue-700 hover:underline text-left font-medium"
                            >
                              {isEditing ? 'Done' : 'Edit'}
                            </button>
                            <button
                              type="button"
                              onClick={() => updateOne(risk.id, { status: 'rejected' })}
                              className="text-rose-700 hover:underline text-left font-medium"
                            >
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={onPrev}
            className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            &larr; Back to Agentic Fit
          </button>
          <button
            type="button"
            onClick={onNext}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
          >
            Continue to FRAME Questions &rarr;
          </button>
        </div>
      </section>
    </div>
  );
}
