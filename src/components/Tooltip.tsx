import { useId, useState } from 'react';

interface TooltipProps {
  label: string;
  body: string;
  specUrl: string;
  checklistUrl: string;
}

export function Tooltip({ label, body, specUrl, checklistUrl }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-slate-300 bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200"
        title={`About ${label}`}
      >
        ?
        <span className="sr-only">Help for {label}</span>
      </button>

      {open && (
        <div
          id={panelId}
          role="region"
          aria-label={`${label} guidance`}
          className="mt-2 sm:absolute sm:left-0 sm:z-20 w-80 max-w-[90vw] rounded-xl border border-slate-300 bg-white p-3.5 shadow-lg text-xs text-slate-700 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <strong className="text-slate-900">{label}</strong>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-slate-500 hover:text-slate-900 font-semibold"
            >
              Close
            </button>
          </div>
          <p>{body}</p>
          <div className="flex flex-wrap gap-3 pt-1 border-t border-slate-100">
            <a
              href={specUrl}
              target="_blank"
              rel="noreferrer"
              className="text-blue-700 underline hover:text-blue-900 font-medium"
            >
              FRAME Specification &nearr;
            </a>
            <a
              href={checklistUrl}
              target="_blank"
              rel="noreferrer"
              className="text-blue-700 underline hover:text-blue-900 font-medium"
            >
              Implementation Checklist &nearr;
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
