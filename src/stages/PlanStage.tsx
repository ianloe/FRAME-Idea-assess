import { useState } from 'react';
import { Phase, Task } from '../schema/assessment';
import { StageBanner } from '../components/StageBanner';

interface PlanStageProps {
  phases: Phase[];
  isStale: boolean;
  isLoading: boolean;
  error: string | null;
  onUpdatePhases: (next: Phase[]) => void;
  onGeneratePlan: () => void;
  onCancel: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export function PlanStage({
  phases,
  isStale,
  isLoading,
  error,
  onUpdatePhases,
  onGeneratePlan,
  onCancel,
  onPrev,
  onNext,
}: PlanStageProps) {
  const [selectedPhaseId, setSelectedPhaseId] = useState<string | 'all'>('all');

  const handleRegenerate = () => {
    const hasProgress = phases.some((p) => p.tasks.some((t) => t.status !== 'todo'));
    if (
      hasProgress &&
      !window.confirm(
        'Regenerating will replace your existing action plan and task progress. Continue?'
      )
    ) {
      return;
    }
    onGeneratePlan();
  };

  const updateTask = (phaseId: string, taskId: string, patch: Partial<Task>) => {
    onUpdatePhases(
      phases.map((p) => {
        if (p.id !== phaseId) return p;
        return {
          ...p,
          tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)),
        };
      })
    );
  };

  const visiblePhases =
    selectedPhaseId === 'all' ? phases : phases.filter((p) => p.id === selectedPhaseId);

  return (
    <div className="space-y-5">
      <StageBanner
        isStale={isStale}
        isLoading={isLoading}
        error={error}
        onRegenerate={handleRegenerate}
        onCancel={onCancel}
        regenerateLabel="Regenerate Plan"
      />

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Phased Action Plan</h1>
            <p className="text-sm text-slate-600 mt-1">
              Roadmap from idea to governed production, with exit gates, effort sizing, and task
              ownership.
            </p>
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={handleRegenerate}
            className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
          >
            {phases.length === 0 ? 'Generate Action Plan' : 'Regenerate Plan'}
          </button>
        </div>

        {phases.length === 0 ? (
          <div className="text-center py-8 bg-slate-50 border border-dashed border-slate-300 rounded-xl">
            <p className="text-sm text-slate-600">
              No action plan generated yet. Click <strong>Generate Action Plan</strong> above to
              build your phased roadmap.
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Phase Timeline</h2>
                {selectedPhaseId !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedPhaseId('all')}
                    className="text-xs font-medium text-blue-700 underline"
                  >
                    Show all phases
                  </button>
                )}
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {phases.map((phase, idx) => {
                  const doneCount = phase.tasks.filter((t) => t.status === 'done').length;
                  const isSelected = selectedPhaseId === phase.id;
                  return (
                    <button
                      key={phase.id}
                      type="button"
                      onClick={() => setSelectedPhaseId(isSelected ? 'all' : phase.id)}
                      className={`text-left p-4 rounded-xl border transition-colors space-y-2 ${
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>Phase {idx + 1}</span>
                        <span>
                          {doneCount}/{phase.tasks.length} done
                        </span>
                      </div>
                      <h3 className="font-bold text-sm leading-snug">{phase.name}</h3>
                      <p
                        className={`text-xs line-clamp-2 ${
                          isSelected ? 'text-slate-300' : 'text-slate-600'
                        }`}
                      >
                        {phase.objective}
                      </p>
                      <div
                        className={`text-[11px] pt-2 border-t ${
                          isSelected
                            ? 'border-slate-700 text-emerald-300'
                            : 'border-slate-200 text-slate-700'
                        }`}
                      >
                        <strong>Exit gate:</strong> {phase.exitGate}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-5">
              {visiblePhases.map((phase) => (
                <div key={phase.id} className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-slate-100 px-4 py-3 border-b border-slate-200">
                    <h3 className="font-bold text-sm text-slate-900">{phase.name}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      <strong>Exit gate:</strong> {phase.exitGate}
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <caption className="sr-only">{phase.name} tasks</caption>
                      <thead className="bg-slate-50 text-xs text-slate-600 uppercase border-b border-slate-200">
                        <tr>
                          <th scope="col" className="p-3">
                            Task
                          </th>
                          <th scope="col" className="p-3">
                            Owner
                          </th>
                          <th scope="col" className="p-3">
                            Effort
                          </th>
                          <th scope="col" className="p-3">
                            FRAME
                          </th>
                          <th scope="col" className="p-3">
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {phase.tasks.map((task) => (
                          <tr key={task.id} className="bg-white">
                            <td className="p-3 align-top max-w-md">
                              <div className="font-semibold text-slate-900">{task.title}</div>
                              <p className="text-xs text-slate-600 mt-0.5">{task.description}</p>
                              {task.dependsOn.length > 0 && (
                                <p className="text-[11px] text-slate-500 mt-1">
                                  Depends on: {task.dependsOn.join(', ')}
                                </p>
                              )}
                            </td>
                            <td className="p-3 align-top">
                              <input
                                type="text"
                                value={task.owner ?? ''}
                                placeholder="Assign..."
                                aria-label={`Owner for ${task.title}`}
                                onChange={(e) =>
                                  updateTask(phase.id, task.id, { owner: e.target.value })
                                }
                                className="w-32 rounded border border-slate-300 px-2 py-1 text-xs"
                              />
                            </td>
                            <td className="p-3 align-top font-semibold text-slate-700">
                              {task.effort}
                            </td>
                            <td className="p-3 align-top font-bold text-slate-700">
                              {task.frameLink ?? '—'}
                            </td>
                            <td className="p-3 align-top">
                              <select
                                value={task.status}
                                aria-label={`Status for ${task.title}`}
                                onChange={(e) =>
                                  updateTask(phase.id, task.id, {
                                    status: e.target.value as Task['status'],
                                  })
                                }
                                className="rounded border border-slate-300 px-2 py-1 text-xs bg-white"
                              >
                                <option value="todo">To do</option>
                                <option value="in-progress">In progress</option>
                                <option value="done">Done</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={onPrev}
            className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            &larr; Back to Metrics
          </button>
          <button
            type="button"
            onClick={onNext}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
          >
            Continue to Summary &amp; Export &rarr;
          </button>
        </div>
      </section>
    </div>
  );
}
