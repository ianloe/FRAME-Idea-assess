import React, { useRef } from 'react';
import { STAGE_ORDER, StageId } from '../schema/assessment';

export type ActivePage = 'wizard' | 'rubric' | 'privacy';

export const STAGE_LABELS: Record<StageId, string> = {
  start: '1. Start',
  extract: '2. Extract',
  fit: '3. Agentic Fit',
  risks: '4. Risks',
  frame: '5. FRAME',
  metrics: '6. Metrics',
  plan: '7. Action Plan',
  summary: '8. Summary',
};

interface LayoutProps {
  title: string;
  currentStage: StageId;
  completedStages: StageId[];
  staleStages: StageId[];
  activePage: ActivePage;
  hasUnsavedChanges: boolean;
  onSelectPage: (page: ActivePage) => void;
  onSelectStage: (stage: StageId) => void;
  onSaveJson: () => void;
  onLoadFile: (file: File) => void;
  onStartNew: () => void;
  children: React.ReactNode;
}

export function Layout({
  title,
  currentStage,
  completedStages,
  staleStages,
  activePage,
  hasUnsavedChanges,
  onSelectPage,
  onSelectStage,
  onSaveJson,
  onLoadFile,
  onStartNew,
  children,
}: LayoutProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectPage('wizard')}
              className="flex items-center gap-3 text-left rounded-lg focus-visible:outline-blue-400"
            >
              <img
                src="/icons/icon-192.png"
                alt="FRAME Idea Assessor logo"
                className="w-10 h-10 rounded-lg object-cover border border-slate-700"
              />
              <div>
                <span className="font-bold text-base sm:text-lg tracking-tight block leading-tight">
                  FRAME Idea Assessor
                </span>
                <span className="text-xs text-slate-300 block truncate max-w-[220px] sm:max-w-xs">
                  {title || 'Untitled Assessment'}
                </span>
              </div>
            </button>

            <span
              aria-live="polite"
              className={`ml-1 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                hasUnsavedChanges
                  ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                  : 'bg-emerald-400/15 text-emerald-200 border border-emerald-400/30'
              }`}
            >
              {hasUnsavedChanges ? 'Unsaved changes' : 'Saved'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSaveJson}
              className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors"
            >
              Save JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium border border-slate-700 transition-colors"
            >
              Load JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-label="Load saved assessment JSON file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onLoadFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={onStartNew}
              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-rose-900/60 text-slate-200 text-sm font-medium border border-slate-700 transition-colors"
            >
              Start new
            </button>
          </div>
        </div>

        <div className="bg-slate-950/70 border-t border-slate-800">
          <div className="max-w-6xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <p className="font-medium text-amber-200">
              Nothing is stored on our servers. Download your file to keep your work.
            </p>
            <nav aria-label="Secondary" className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => onSelectPage(activePage === 'rubric' ? 'wizard' : 'rubric')}
                className={`hover:text-white underline-offset-4 ${
                  activePage === 'rubric' ? 'underline text-white font-semibold' : ''
                }`}
              >
                {activePage === 'rubric' ? 'Back to Assessment' : 'How scoring works'}
              </button>
              <button
                type="button"
                onClick={() => onSelectPage(activePage === 'privacy' ? 'wizard' : 'privacy')}
                className={`hover:text-white underline-offset-4 ${
                  activePage === 'privacy' ? 'underline text-white font-semibold' : ''
                }`}
              >
                {activePage === 'privacy' ? 'Back to Assessment' : 'Privacy'}
              </button>
            </nav>
          </div>
        </div>
      </header>

      {activePage === 'wizard' && (
        <nav
          aria-label="Assessment stages"
          className="bg-white border-b border-slate-200 overflow-x-auto"
        >
          <ol className="max-w-6xl mx-auto px-4 py-2.5 flex items-center gap-1.5 min-w-max">
            {STAGE_ORDER.map((stage) => {
              const isCurrent = stage === currentStage;
              const isDone = completedStages.includes(stage);
              const isStale = staleStages.includes(stage);
              return (
                <li key={stage}>
                  <button
                    type="button"
                    onClick={() => onSelectStage(stage)}
                    aria-current={isCurrent ? 'step' : undefined}
                    className={`px-3 py-1.5 rounded-md text-xs sm:text-sm font-medium flex items-center gap-1.5 transition-colors ${
                      isCurrent
                        ? 'bg-slate-900 text-white'
                        : isDone
                          ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <span>{STAGE_LABELS[stage]}</span>
                    {isStale && (
                      <span
                        title="May be out of date"
                        className="inline-block w-2 h-2 rounded-full bg-amber-500"
                        aria-label="may be out of date"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      <main id="main-content" tabIndex={-1} className="flex-1 max-w-6xl w-full mx-auto px-4 py-6">
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 px-4 text-xs text-slate-600">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>
            FRAME Idea Assessor · Based on{' '}
            <a
              href="https://github.com/ianloe/FRAME"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-slate-900"
            >
              FRAME v1.0
            </a>
          </span>
          <span>Stateless client-side session · No database · No tracking</span>
        </div>
      </footer>
    </div>
  );
}
