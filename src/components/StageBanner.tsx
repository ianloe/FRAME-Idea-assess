interface StageBannerProps {
  isStale: boolean;
  isLoading: boolean;
  error: string | null;
  onRegenerate?: () => void;
  onCancel?: () => void;
  regenerateLabel?: string;
}

export function StageBanner({
  isStale,
  isLoading,
  error,
  onRegenerate,
  onCancel,
  regenerateLabel = 'Regenerate',
}: StageBannerProps) {
  return (
    <div className="space-y-3">
      {isStale && !isLoading && (
        <div
          role="status"
          className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-950"
        >
          <span>
            <strong>May be out of date:</strong> Earlier inputs were edited after this stage was
            generated.
          </span>
          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              className="px-3 py-1.5 rounded-md bg-amber-900 text-white text-xs font-semibold hover:bg-amber-800"
            >
              {regenerateLabel}
            </button>
          )}
        </div>
      )}

      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm text-blue-950"
        >
          <div className="flex items-center gap-2.5">
            <span
              className="inline-block w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"
              aria-hidden="true"
            />
            <span>Analyzing with AI&hellip;</span>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-1 rounded-md bg-white border border-blue-300 text-blue-900 text-xs font-semibold hover:bg-blue-100"
            >
              Cancel
            </button>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-sm text-rose-900"
        >
          {error}
        </div>
      )}
    </div>
  );
}
