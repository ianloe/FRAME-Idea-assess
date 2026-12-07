import { useEffect, useRef, useState } from 'react';
import { ActivePage, Layout } from './components/Layout';
import {
  Assessment,
  ExtractedFacts,
  FitDimension,
  FrameQuestion,
  Metric,
  Phase,
  Risk,
  STAGE_ORDER,
  StageId,
  computeSectionCompleteness,
  createEmptyAssessment,
} from './schema/assessment';
import {
  clearSessionStorage,
  downloadAssessmentJson,
  loadFromSessionStorage,
  parseAssessmentFile,
  saveToSessionStorage,
} from './lib/storage';
import { SessionExpiredError, postJson } from './lib/apiClient';
import { FitDimensionKey, computeFitVerdict } from './config/fit';
import { FRAME_ORDER } from './config/frame';
import type { FrameDraftResponse } from './prompts/frameQuestions';
import { StartStage } from './stages/StartStage';
import { ExtractStage } from './stages/ExtractStage';
import { FitStage } from './stages/FitStage';
import { RisksStage } from './stages/RisksStage';
import { FrameStage } from './stages/FrameStage';
import { MetricsStage } from './stages/MetricsStage';
import { PlanStage } from './stages/PlanStage';
import { SummaryStage } from './stages/SummaryStage';
import { RubricPage } from './pages/RubricPage';
import { PrivacyPage } from './pages/PrivacyPage';

export function App() {
  const [assessment, setAssessment] = useState<Assessment>(
    () => loadFromSessionStorage() ?? createEmptyAssessment()
  );
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [activePage, setActivePage] = useState<ActivePage>('wizard');
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [loadingStage, setLoadingStage] = useState<StageId | null>(null);
  const [stageError, setStageError] = useState<Partial<Record<StageId, string>>>({});
  const [sessionExpired, setSessionExpired] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    saveToSessionStorage(assessment);
  }, [assessment]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsavedChanges]);

  const mutateAssessment = (updater: (prev: Assessment) => Assessment) => {
    setAssessment((prev) => {
      const next = updater(prev);
      return {
        ...next,
        meta: {
          ...next.meta,
          updatedAt: new Date().toISOString(),
        },
      };
    });
    setHasUnsavedChanges(true);
    setStatusBanner(null);
  };

  const markDownstreamStale = (fromStage: StageId, prevStale: StageId[]): StageId[] => {
    const idx = STAGE_ORDER.indexOf(fromStage);
    const downstream = STAGE_ORDER.slice(idx + 1).filter((s) => s !== 'summary');
    return Array.from(new Set([...prevStale, ...downstream]));
  };

  const cancelRunningRequest = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoadingStage(null);
  };

  const runExtract = async () => {
    cancelRunningRequest();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingStage('start');
    setStageError((prev) => ({ ...prev, start: undefined, extract: undefined }));

    try {
      const res = await postJson<{
        suggestedTitle: string;
        extractedFacts: ExtractedFacts;
      }>('/api/extract', { rawText: assessment.input.rawText }, controller.signal);

      mutateAssessment((prev) => ({
        ...prev,
        meta: {
          ...prev.meta,
          title:
            !prev.meta.title || prev.meta.title === 'Untitled Assessment'
              ? res.suggestedTitle
              : prev.meta.title,
        },
        input: {
          ...prev.input,
          extractedFacts: res.extractedFacts,
        },
        history: {
          ...prev.history,
          stage: 'extract',
          completedStages: Array.from(new Set([...prev.history.completedStages, 'start'])),
          staleStages: prev.history.staleStages.filter((s) => s !== 'extract'),
        },
      }));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof SessionExpiredError) {
        setSessionExpired(true);
      }
      const message = err instanceof Error ? err.message : 'Extraction failed.';
      setStageError((prev) => ({ ...prev, start: message, extract: message }));
    } finally {
      setLoadingStage(null);
      abortRef.current = null;
    }
  };

  const runFit = async () => {
    cancelRunningRequest();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingStage('fit');
    setStageError((prev) => ({ ...prev, fit: undefined }));

    try {
      const res = await postJson<{
        dimensions: FitDimension[];
        verdict: Assessment['fit']['verdict'];
        verdictRationale: string;
      }>(
        '/api/fit',
        {
          rawText: assessment.input.rawText,
          extractedFacts: assessment.input.extractedFacts,
        },
        controller.signal
      );

      mutateAssessment((prev) => ({
        ...prev,
        fit: {
          dimensions: res.dimensions,
          verdict: res.verdict,
          verdictRationale: res.verdictRationale,
          userOverrides: [],
        },
        history: {
          ...prev.history,
          stage: 'fit',
          completedStages: Array.from(new Set([...prev.history.completedStages, 'extract', 'fit'])),
          staleStages: prev.history.staleStages.filter((s) => s !== 'fit'),
        },
      }));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof SessionExpiredError) {
        setSessionExpired(true);
      }
      const message = err instanceof Error ? err.message : 'Fit analysis failed.';
      setStageError((prev) => ({ ...prev, fit: message }));
    } finally {
      setLoadingStage(null);
      abortRef.current = null;
    }
  };

  const runRisks = async () => {
    cancelRunningRequest();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingStage('risks');
    setStageError((prev) => ({ ...prev, risks: undefined }));

    try {
      const res = await postJson<{ risks: Risk[] }>(
        '/api/risks',
        {
          rawText: assessment.input.rawText,
          extractedFacts: assessment.input.extractedFacts,
          fitVerdict: assessment.fit.verdict,
          fitDimensions: assessment.fit.dimensions,
        },
        controller.signal
      );

      mutateAssessment((prev) => ({
        ...prev,
        risks: res.risks,
        history: {
          ...prev.history,
          stage: 'risks',
          completedStages: Array.from(new Set([...prev.history.completedStages, 'fit', 'risks'])),
          staleStages: prev.history.staleStages.filter((s) => s !== 'risks'),
        },
      }));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof SessionExpiredError) {
        setSessionExpired(true);
      }
      const message = err instanceof Error ? err.message : 'Risk generation failed.';
      setStageError((prev) => ({ ...prev, risks: message }));
    } finally {
      setLoadingStage(null);
      abortRef.current = null;
    }
  };

  const runFrameDraft = async () => {
    cancelRunningRequest();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingStage('frame');
    setStageError((prev) => ({ ...prev, frame: undefined }));

    try {
      const acceptedRiskTitles = assessment.risks
        .filter((r) => r.status !== 'rejected')
        .map((r) => r.title)
        .slice(0, 20);

      const res = await postJson<FrameDraftResponse>(
        '/api/frame-questions',
        {
          rawText: assessment.input.rawText,
          extractedFacts: assessment.input.extractedFacts,
          fitVerdict: assessment.fit.verdict,
          acceptedRiskTitles,
        },
        controller.signal
      );

      mutateAssessment((prev) => {
        const nextFrame = { ...prev.frame };
        for (const key of FRAME_ORDER) {
          const existing = prev.frame[key].questions;
          const aiDim = res.dimensions[key];
          const updatedExisting: FrameQuestion[] = existing.map((q) => {
            // Never overwrite user-answered questions
            if (q.status === 'answered' && q.source === 'user') return q;
            const match = aiDim.seededAnswers.find((s) => s.id === q.id);
            if (!match) return q;
            if (match.suggestedAnswer.trim()) {
              return {
                ...q,
                answer: match.suggestedAnswer.trim(),
                source: 'ai-suggested',
                status: 'open',
              };
            }
            if (match.skipRecommended && q.status === 'open') {
              return { ...q, source: 'ai-suggested', status: 'skipped' };
            }
            return q;
          });

          const existingIds = new Set(updatedExisting.map((q) => q.id));
          const followUps: FrameQuestion[] = aiDim.followUpQuestions
            .filter((fq) => !existingIds.has(fq.id))
            .map((fq) => ({
              id: fq.id,
              text: fq.text,
              answer: fq.suggestedAnswer.trim(),
              source: 'ai-suggested',
              status: 'open',
            }));

          const merged = [...updatedExisting, ...followUps];
          nextFrame[key] = {
            questions: merged,
            completeness: computeSectionCompleteness(merged),
          };
        }

        return {
          ...prev,
          frame: nextFrame,
          history: {
            ...prev.history,
            stage: 'frame',
            completedStages: Array.from(new Set([...prev.history.completedStages, 'frame'])),
            staleStages: prev.history.staleStages.filter((s) => s !== 'frame'),
          },
        };
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof SessionExpiredError) {
        setSessionExpired(true);
      }
      const message = err instanceof Error ? err.message : 'FRAME question drafting failed.';
      setStageError((prev) => ({ ...prev, frame: message }));
    } finally {
      setLoadingStage(null);
      abortRef.current = null;
    }
  };

  const runMetrics = async () => {
    cancelRunningRequest();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingStage('metrics');
    setStageError((prev) => ({ ...prev, metrics: undefined }));

    try {
      const focusSummary = assessment.frame.F.questions
        .filter((q) => q.answer.trim())
        .map((q) => `${q.text}: ${q.answer}`)
        .join('\n')
        .slice(0, 3_500);

      const res = await postJson<{ metrics: Metric[] }>(
        '/api/metrics',
        {
          rawText: assessment.input.rawText.slice(0, 20_000),
          extractedFacts: assessment.input.extractedFacts,
          fitVerdict: assessment.fit.verdict,
          focusSummary,
        },
        controller.signal
      );

      mutateAssessment((prev) => ({
        ...prev,
        metrics: res.metrics,
        history: {
          ...prev.history,
          stage: 'metrics',
          completedStages: Array.from(new Set([...prev.history.completedStages, 'metrics'])),
          staleStages: prev.history.staleStages.filter((s) => s !== 'metrics'),
        },
      }));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof SessionExpiredError) {
        setSessionExpired(true);
      }
      const message = err instanceof Error ? err.message : 'Metrics generation failed.';
      setStageError((prev) => ({ ...prev, metrics: message }));
    } finally {
      setLoadingStage(null);
      abortRef.current = null;
    }
  };

  const runPlan = async () => {
    cancelRunningRequest();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingStage('plan');
    setStageError((prev) => ({ ...prev, plan: undefined }));

    try {
      const computed = computeFitVerdict(assessment.fit.dimensions);
      const topRiskTitles = assessment.risks
        .filter((r) => r.status !== 'rejected')
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 10)
        .map((r) => r.title);
      const openFrameCount = FRAME_ORDER.reduce(
        (sum, key) =>
          sum + assessment.frame[key].questions.filter((q) => q.status === 'open').length,
        0
      );

      const res = await postJson<{ phases: Phase[] }>(
        '/api/plan',
        {
          extractedFacts: assessment.input.extractedFacts,
          fitVerdict: assessment.fit.verdict || computed.verdict,
          blockingDimensions: computed.blockingDimensions,
          topRiskTitles,
          openFrameCount,
        },
        controller.signal
      );

      mutateAssessment((prev) => ({
        ...prev,
        plan: { phases: res.phases },
        history: {
          ...prev.history,
          stage: 'plan',
          completedStages: Array.from(new Set([...prev.history.completedStages, 'plan'])),
          staleStages: prev.history.staleStages.filter((s) => s !== 'plan'),
        },
      }));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof SessionExpiredError) {
        setSessionExpired(true);
      }
      const message = err instanceof Error ? err.message : 'Action plan generation failed.';
      setStageError((prev) => ({ ...prev, plan: message }));
    } finally {
      setLoadingStage(null);
      abortRef.current = null;
    }
  };

  const handleOverrideScore = (key: FitDimensionKey, newScore: number, note: string) => {
    mutateAssessment((prev) => {
      const target = prev.fit.dimensions.find((d) => d.key === key);
      if (!target) return prev;
      const updatedDims = prev.fit.dimensions.map((d) =>
        d.key === key ? { ...d, score: newScore } : d
      );
      const computed = computeFitVerdict(updatedDims);
      return {
        ...prev,
        fit: {
          dimensions: updatedDims,
          verdict: computed.verdict,
          verdictRationale: computed.rationale,
          userOverrides: [
            ...prev.fit.userOverrides,
            {
              dimensionKey: key,
              originalScore: target.score,
              overrideScore: newScore,
              note,
              overriddenAt: new Date().toISOString(),
            },
          ],
        },
        history: {
          ...prev.history,
          staleStages: markDownstreamStale('fit', prev.history.staleStages),
        },
      };
    });
  };

  const handleSaveJson = () => {
    downloadAssessmentJson(assessment);
    setHasUnsavedChanges(false);
    setStatusBanner({ type: 'success', message: 'Assessment downloaded as JSON.' });
  };

  const handleLoadFile = async (file: File) => {
    try {
      const loaded = await parseAssessmentFile(file);
      setAssessment(loaded);
      setHasUnsavedChanges(false);
      setActivePage('wizard');
      setStatusBanner({
        type: 'success',
        message: `Loaded "${loaded.meta.title || 'Untitled Assessment'}" at stage ${loaded.history.stage}.`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not load file.';
      setStatusBanner({ type: 'error', message });
      throw err;
    }
  };

  const handleStartNew = () => {
    if (
      hasUnsavedChanges &&
      !window.confirm('You have unsaved changes. Start a new assessment and discard them?')
    ) {
      return;
    }
    cancelRunningRequest();
    clearSessionStorage();
    setAssessment(createEmptyAssessment());
    setHasUnsavedChanges(false);
    setActivePage('wizard');
    setStatusBanner({ type: 'success', message: 'Started a fresh assessment.' });
  };

  const goToStage = (stage: StageId) => {
    setActivePage('wizard');
    setAssessment((prev) => ({
      ...prev,
      history: {
        ...prev.history,
        stage,
      },
    }));
  };

  const currentIndex = STAGE_ORDER.indexOf(assessment.history.stage);
  void currentIndex;

  const renderWizardStage = () => {
    switch (assessment.history.stage) {
      case 'start':
        return (
          <StartStage
            assessment={assessment}
            isExtracting={loadingStage === 'start'}
            extractError={stageError.start ?? null}
            onUpdateMeta={(patch) =>
              mutateAssessment((prev) => ({ ...prev, meta: { ...prev.meta, ...patch } }))
            }
            onUpdateRawText={(rawText) =>
              mutateAssessment((prev) => ({
                ...prev,
                input: { ...prev.input, rawText },
                history: {
                  ...prev.history,
                  staleStages: markDownstreamStale('start', prev.history.staleStages),
                },
              }))
            }
            onLoadFile={handleLoadFile}
            onRunExtract={() => void runExtract()}
            onCancelExtract={cancelRunningRequest}
            onSkipToExtract={() => goToStage('extract')}
          />
        );
      case 'extract':
        return (
          <ExtractStage
            facts={assessment.input.extractedFacts}
            isStale={assessment.history.staleStages.includes('extract')}
            isLoading={loadingStage === 'fit' || loadingStage === 'start'}
            error={stageError.extract ?? stageError.fit ?? null}
            onUpdateFacts={(extractedFacts) =>
              mutateAssessment((prev) => ({
                ...prev,
                input: { ...prev.input, extractedFacts },
                history: {
                  ...prev.history,
                  staleStages: markDownstreamStale('extract', prev.history.staleStages),
                },
              }))
            }
            onRegenerate={() => void runExtract()}
            onCancel={cancelRunningRequest}
            onPrev={() => goToStage('start')}
            onAnalyzeFit={() => void runFit()}
          />
        );
      case 'fit':
        return (
          <FitStage
            dimensions={assessment.fit.dimensions}
            verdict={assessment.fit.verdict}
            verdictRationale={assessment.fit.verdictRationale}
            userOverrides={assessment.fit.userOverrides}
            isStale={assessment.history.staleStages.includes('fit')}
            isLoading={loadingStage === 'fit'}
            error={stageError.fit ?? null}
            onOverrideScore={handleOverrideScore}
            onRegenerate={() => void runFit()}
            onCancel={cancelRunningRequest}
            onOpenRubric={() => setActivePage('rubric')}
            onPrev={() => goToStage('extract')}
            onNext={() => goToStage('risks')}
          />
        );
      case 'risks':
        return (
          <RisksStage
            risks={assessment.risks}
            isStale={assessment.history.staleStages.includes('risks')}
            isLoading={loadingStage === 'risks'}
            error={stageError.risks ?? null}
            onUpdateRisks={(risks) =>
              mutateAssessment((prev) => ({
                ...prev,
                risks,
                history: {
                  ...prev.history,
                  staleStages: markDownstreamStale('risks', prev.history.staleStages),
                },
              }))
            }
            onGenerateRisks={() => void runRisks()}
            onCancel={cancelRunningRequest}
            onPrev={() => goToStage('fit')}
            onNext={() => goToStage('frame')}
          />
        );
      case 'frame':
        return (
          <FrameStage
            frame={assessment.frame}
            isStale={assessment.history.staleStages.includes('frame')}
            isLoading={loadingStage === 'frame'}
            error={stageError.frame ?? null}
            onUpdateFrame={(frame) =>
              mutateAssessment((prev) => ({
                ...prev,
                frame,
                history: {
                  ...prev.history,
                  staleStages: markDownstreamStale('frame', prev.history.staleStages),
                },
              }))
            }
            onDraftSuggestions={() => void runFrameDraft()}
            onCancel={cancelRunningRequest}
            onPrev={() => goToStage('risks')}
            onNext={() => goToStage('metrics')}
          />
        );
      case 'metrics':
        return (
          <MetricsStage
            metrics={assessment.metrics}
            isStale={assessment.history.staleStages.includes('metrics')}
            isLoading={loadingStage === 'metrics'}
            error={stageError.metrics ?? null}
            onUpdateMetrics={(metrics) =>
              mutateAssessment((prev) => ({
                ...prev,
                metrics,
                history: {
                  ...prev.history,
                  staleStages: markDownstreamStale('metrics', prev.history.staleStages),
                },
              }))
            }
            onGenerateMetrics={() => void runMetrics()}
            onCancel={cancelRunningRequest}
            onPrev={() => goToStage('frame')}
            onNext={() => goToStage('plan')}
          />
        );
      case 'plan':
        return (
          <PlanStage
            phases={assessment.plan.phases}
            isStale={assessment.history.staleStages.includes('plan')}
            isLoading={loadingStage === 'plan'}
            error={stageError.plan ?? null}
            onUpdatePhases={(phases) =>
              mutateAssessment((prev) => ({
                ...prev,
                plan: { phases },
                history: {
                  ...prev.history,
                  staleStages: markDownstreamStale('plan', prev.history.staleStages),
                },
              }))
            }
            onGeneratePlan={() => void runPlan()}
            onCancel={cancelRunningRequest}
            onPrev={() => goToStage('metrics')}
            onNext={() => goToStage('summary')}
          />
        );
      case 'summary':
        return (
          <SummaryStage
            assessment={assessment}
            onSaveJson={handleSaveJson}
            onPrev={() => goToStage('plan')}
          />
        );
    }
  };

  return (
    <Layout
      title={assessment.meta.title}
      currentStage={assessment.history.stage}
      completedStages={assessment.history.completedStages}
      staleStages={assessment.history.staleStages}
      activePage={activePage}
      hasUnsavedChanges={hasUnsavedChanges}
      onSelectPage={setActivePage}
      onSelectStage={goToStage}
      onSaveJson={handleSaveJson}
      onLoadFile={(file) => {
        void handleLoadFile(file).catch(() => {});
      }}
      onStartNew={handleStartNew}
    >
      {sessionExpired && (
        <div
          role="alert"
          className="mb-4 px-4 py-3 rounded-xl bg-amber-50 border border-amber-400 text-amber-950 text-sm flex flex-wrap items-center justify-between gap-3"
        >
          <span>
            Your session has expired. Your work is kept in this tab. Please sign in again.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveJson}
              className="px-3 py-1.5 rounded-md bg-white border border-amber-400 text-amber-950 text-xs font-semibold hover:bg-amber-100"
            >
              Save JSON now
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
            >
              Sign in again
            </button>
          </div>
        </div>
      )}

      {statusBanner && (
        <div
          role={statusBanner.type === 'error' ? 'alert' : 'status'}
          className={`mb-4 px-4 py-2.5 rounded-lg text-sm flex items-center justify-between gap-3 ${
            statusBanner.type === 'error'
              ? 'bg-rose-50 border border-rose-200 text-rose-900'
              : 'bg-emerald-50 border border-emerald-200 text-emerald-900'
          }`}
        >
          <span>{statusBanner.message}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {activePage === 'rubric' && <RubricPage onBack={() => setActivePage('wizard')} />}
      {activePage === 'privacy' && <PrivacyPage onBack={() => setActivePage('wizard')} />}
      {activePage === 'wizard' && renderWizardStage()}
    </Layout>
  );
}

export default App;
