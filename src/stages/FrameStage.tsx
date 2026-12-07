import { useState } from 'react';
import { FRAME_DIMENSIONS, FRAME_ORDER, FrameDimensionKey } from '../config/frame';
import { Assessment, FrameQuestion, computeSectionCompleteness } from '../schema/assessment';
import { CompletenessRing } from '../components/CompletenessRing';
import { Tooltip } from '../components/Tooltip';
import { StageBanner } from '../components/StageBanner';

interface FrameStageProps {
  frame: Assessment['frame'];
  isStale: boolean;
  isLoading: boolean;
  error: string | null;
  onUpdateFrame: (next: Assessment['frame']) => void;
  onDraftSuggestions: () => void;
  onCancel: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export function FrameStage({
  frame,
  isStale,
  isLoading,
  error,
  onUpdateFrame,
  onDraftSuggestions,
  onCancel,
  onPrev,
  onNext,
}: FrameStageProps) {
  const [activeDim, setActiveDim] = useState<FrameDimensionKey>('F');
  const [newQuestionText, setNewQuestionText] = useState('');

  const overallCompleteness = Math.round(
    FRAME_ORDER.reduce((sum, key) => sum + frame[key].completeness, 0) / FRAME_ORDER.length
  );

  const section = frame[activeDim];
  const dimConfig = FRAME_DIMENSIONS[activeDim];

  const updateQuestions = (key: FrameDimensionKey, nextQuestions: FrameQuestion[]) => {
    onUpdateFrame({
      ...frame,
      [key]: {
        questions: nextQuestions,
        completeness: computeSectionCompleteness(nextQuestions),
      },
    });
  };

  const updateQuestion = (qId: string, patch: Partial<FrameQuestion>) => {
    updateQuestions(
      activeDim,
      section.questions.map((q) => (q.id === qId ? { ...q, ...patch } : q))
    );
  };

  const addCustomQuestion = () => {
    const trimmed = newQuestionText.trim();
    if (!trimmed) return;
    const next: FrameQuestion = {
      id: `${activeDim}-custom-${Date.now()}`,
      text: trimmed,
      answer: '',
      source: 'user',
      status: 'open',
    };
    updateQuestions(activeDim, [...section.questions, next]);
    setNewQuestionText('');
  };

  return (
    <div className="space-y-5">
      <StageBanner
        isStale={isStale}
        isLoading={isLoading}
        error={error}
        onRegenerate={onDraftSuggestions}
        onCancel={onCancel}
        regenerateLabel="Refresh AI Suggestions"
      />

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">FRAME Governance Questions</h1>
            <p className="text-sm text-slate-600 mt-1">
              Complete each FRAME dimension one at a time. AI-suggested answers are clearly
              labelled and require your confirmation.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
              <span className="text-xs font-medium text-slate-600">Overall</span>
              <CompletenessRing percent={overallCompleteness} size={38} label="Overall FRAME completeness" />
            </div>
            <button
              type="button"
              disabled={isLoading}
              onClick={onDraftSuggestions}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              {isLoading ? 'Drafting...' : 'Draft AI Suggestions'}
            </button>
          </div>
        </div>

        <div role="tablist" aria-label="FRAME dimensions" className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {FRAME_ORDER.map((key) => {
            const cfg = FRAME_DIMENSIONS[key];
            const sec = frame[key];
            const isSelected = activeDim === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveDim(key)}
                className={`p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <div>
                  <span className="font-bold text-sm block">
                    {key} · {cfg.name}
                  </span>
                  <span className={`text-[11px] ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                    {cfg.shortTagline}
                  </span>
                </div>
                <span
                  className={`text-xs font-bold tabular-nums ${
                    isSelected ? 'text-blue-300' : 'text-slate-700'
                  }`}
                >
                  {sec.completeness}%
                </span>
              </button>
            );
          })}
        </div>

        <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                {dimConfig.key} — {dimConfig.name}
              </h2>
              <Tooltip
                label={dimConfig.name}
                body={dimConfig.definition}
                specUrl={dimConfig.specUrl}
                checklistUrl={dimConfig.checklistUrl}
              />
            </div>
            <p className="text-sm text-slate-700">{dimConfig.definition}</p>
          </div>
          <CompletenessRing
            percent={section.completeness}
            size={52}
            label={`${dimConfig.name} completeness`}
          />
        </div>

        <div className="space-y-4">
          {section.questions.map((q, idx) => {
            const seedMeta = dimConfig.seedQuestions.find((sq) => sq.id === q.id);
            const isAiPending = q.source === 'ai-suggested' && q.status === 'open';

            return (
              <article
                key={q.id}
                className="border border-slate-200 rounded-xl p-4 space-y-3 bg-white"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-500">
                        {seedMeta?.checklistRef ? `Checklist ${seedMeta.checklistRef}` : `Q${idx + 1}`}
                      </span>
                      {isAiPending && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-semibold">
                          AI suggested, please confirm
                        </span>
                      )}
                      {q.status === 'answered' && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-semibold">
                          Confirmed
                        </span>
                      )}
                      {q.status === 'skipped' && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-semibold">
                          Skipped
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900">{q.text}</h3>
                    {seedMeta?.hint && <p className="text-xs text-slate-500">{seedMeta.hint}</p>}
                  </div>
                </div>

                <textarea
                  rows={3}
                  aria-label={q.text}
                  value={q.answer}
                  onChange={(e) =>
                    updateQuestion(q.id, {
                      answer: e.target.value,
                      source: 'user',
                      status: e.target.value.trim() ? 'answered' : 'open',
                    })
                  }
                  placeholder="Enter your governance answer..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600"
                />

                <div className="flex flex-wrap items-center gap-2 justify-end">
                  {q.answer.trim() && q.status !== 'answered' && (
                    <button
                      type="button"
                      onClick={() => updateQuestion(q.id, { status: 'answered' })}
                      className="px-3 py-1 rounded-md bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500"
                    >
                      Accept Answer
                    </button>
                  )}
                  {q.status !== 'skipped' ? (
                    <button
                      type="button"
                      onClick={() => updateQuestion(q.id, { status: 'skipped' })}
                      className="px-3 py-1 rounded-md border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50"
                    >
                      Skip (N/A)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => updateQuestion(q.id, { status: 'open' })}
                      className="px-3 py-1 rounded-md border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-50"
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <div className="flex gap-2 pt-2">
          <input
            type="text"
            value={newQuestionText}
            onChange={(e) => setNewQuestionText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustomQuestion();
              }
            }}
            placeholder={`Add a custom ${dimConfig.name} question...`}
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={addCustomQuestion}
            className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-sm font-semibold text-slate-800"
          >
            Add Question
          </button>
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={onPrev}
            className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            &larr; Back to Risks
          </button>
          <button
            type="button"
            onClick={onNext}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
          >
            Continue to Metrics &rarr;
          </button>
        </div>
      </section>
    </div>
  );
}
