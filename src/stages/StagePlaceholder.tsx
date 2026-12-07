import { StageId } from '../schema/assessment';
import { STAGE_LABELS } from '../components/Layout';

interface StagePlaceholderProps {
  stage: StageId;
  description: string;
  onPrev: () => void;
  onNext?: () => void;
}

export function StagePlaceholder({ stage, description, onPrev, onNext }: StagePlaceholderProps) {
  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-slate-900">{STAGE_LABELS[stage]}</h1>
        <span className="text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-medium">
          Skeleton stage
        </span>
      </div>
      <p className="text-sm text-slate-600">{description}</p>
      <div className="flex items-center justify-between pt-4 border-t border-slate-100">
        <button
          type="button"
          onClick={onPrev}
          className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
        >
          &larr; Previous
        </button>
        {onNext && (
          <button
            type="button"
            onClick={onNext}
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
          >
            Next &rarr;
          </button>
        )}
      </div>
    </section>
  );
}
