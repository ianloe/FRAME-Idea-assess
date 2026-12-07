import React, { useState } from 'react';
import { Assessment } from '../schema/assessment';
import { MAX_INPUT_WORDS, countWords, extractDocumentText } from '../lib/fileParser';
import { StageBanner } from '../components/StageBanner';

interface StartStageProps {
  assessment: Assessment;
  isExtracting: boolean;
  extractError: string | null;
  onUpdateMeta: (patch: Partial<Assessment['meta']>) => void;
  onUpdateRawText: (rawText: string) => void;
  onLoadFile: (file: File) => Promise<void>;
  onRunExtract: () => void;
  onCancelExtract: () => void;
  onSkipToExtract: () => void;
}

export function StartStage({
  assessment,
  isExtracting,
  extractError,
  onUpdateMeta,
  onUpdateRawText,
  onLoadFile,
  onRunExtract,
  onCancelExtract,
  onSkipToExtract,
}: StartStageProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [docNotice, setDocNotice] = useState<string | null>(null);
  const [isParsingDoc, setIsParsingDoc] = useState(false);

  const wordCount = countWords(assessment.input.rawText);

  const handleJsonDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    setLoadError(null);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    try {
      await onLoadFile(file);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load assessment file.');
    }
  };

  const handleDocumentUpload = async (file: File) => {
    setDocNotice(null);
    setLoadError(null);
    setIsParsingDoc(true);
    try {
      const parsed = await extractDocumentText(file);
      onUpdateRawText(parsed.text);
      setDocNotice(
        parsed.truncated
          ? `Extracted text from "${file.name}" and capped at ${MAX_INPUT_WORDS.toLocaleString()} words.`
          : `Loaded ${parsed.wordCount.toLocaleString()} words from "${file.name}".`
      );
    } catch (err) {
      setDocNotice(err instanceof Error ? err.message : 'Failed to parse document.');
    } finally {
      setIsParsingDoc(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 text-sm text-amber-950">
        <strong>Privacy notice:</strong> Do not paste confidential, regulated, or personal data
        (PII). Text you submit for analysis is sent to the configured LLM provider via OpenRouter,
        and nothing is retained on our servers.
      </div>

      <StageBanner
        isStale={false}
        isLoading={isExtracting}
        error={extractError}
        onCancel={onCancelExtract}
      />

      <div className="grid lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h1 className="text-xl font-bold text-slate-900">Describe Your AI Idea or Business Case</h1>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="assessment-title" className="block text-sm font-medium text-slate-700 mb-1">
                Assessment title
              </label>
              <input
                id="assessment-title"
                type="text"
                value={assessment.meta.title}
                onChange={(e) => onUpdateMeta({ title: e.target.value })}
                placeholder="e.g., Claims Triage Agent"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600"
              />
            </div>
            <div>
              <label htmlFor="assessment-author" className="block text-sm font-medium text-slate-700 mb-1">
                Author (optional)
              </label>
              <input
                id="assessment-author"
                type="text"
                value={assessment.meta.author ?? ''}
                onChange={(e) => onUpdateMeta({ author: e.target.value })}
                placeholder="Your name or role"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5">
            <span className="text-xs text-slate-700">
              Upload a document (<code>.txt</code>, <code>.md</code>, <code>.docx</code>,{' '}
              <code>.pdf</code>) — extracted client-side, capped at 20,000 words.
            </span>
            <label className="cursor-pointer px-3 py-1.5 rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-800">
              {isParsingDoc ? 'Reading file...' : 'Upload document'}
              <input
                type="file"
                accept=".txt,.md,.markdown,.docx,.pdf"
                disabled={isParsingDoc}
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleDocumentUpload(file);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          {docNotice && (
            <p className="text-xs text-slate-700 bg-slate-100 px-3 py-2 rounded-md">{docNotice}</p>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="idea-raw-text" className="block text-sm font-medium text-slate-700">
                Idea / business case text
              </label>
              <span
                className={`text-xs ${
                  wordCount > MAX_INPUT_WORDS ? 'text-rose-700 font-semibold' : 'text-slate-500'
                }`}
              >
                {wordCount.toLocaleString()} / {MAX_INPUT_WORDS.toLocaleString()} words
              </span>
            </div>
            <textarea
              id="idea-raw-text"
              rows={10}
              value={assessment.input.rawText}
              onChange={(e) => onUpdateRawText(e.target.value)}
              placeholder="Paste your business case, problem statement, target users, workflows, data sources, and expected outcomes..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={onSkipToExtract}
              className="text-xs font-medium text-slate-600 underline hover:text-slate-900"
            >
              Skip AI extraction &amp; enter facts manually
            </button>
            <button
              type="button"
              disabled={isExtracting || assessment.input.rawText.trim().length < 20}
              onClick={onRunExtract}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
            >
              {isExtracting ? 'Extracting facts...' : 'Extract Key Facts →'}
            </button>
          </div>
        </section>

        <aside className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Load Saved Assessment</h2>
          <p className="text-sm text-slate-600">
            Resume an earlier session by dropping your <code>.json</code> file here or selecting it
            from your device.
          </p>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleJsonDrop}
            className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
              isDragging
                ? 'border-blue-600 bg-blue-50'
                : 'border-slate-300 bg-slate-50 hover:border-slate-400'
            }`}
          >
            <p className="text-sm font-medium text-slate-700 mb-3">
              Drag &amp; drop a saved <code>.json</code> file
            </p>
            <label className="inline-block cursor-pointer px-3 py-1.5 rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-sm font-medium text-slate-800">
              Choose JSON file
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={async (e) => {
                  setLoadError(null);
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    await onLoadFile(file);
                  } catch (err) {
                    setLoadError(
                      err instanceof Error ? err.message : 'Failed to load assessment file.'
                    );
                  }
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          {loadError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800"
            >
              {loadError}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
