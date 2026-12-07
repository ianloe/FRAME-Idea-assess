import { Risk } from '../schema/assessment';

interface RiskHeatMapProps {
  risks: Risk[];
  selectedCell: { likelihood: number; impact: number } | null;
  onSelectCell: (cell: { likelihood: number; impact: number } | null) => void;
}

function getBand(rating: number): { label: string; classes: string } {
  if (rating >= 15) {
    return {
      label: 'Crit',
      classes: 'bg-rose-100 border-rose-400 text-rose-950',
    };
  }
  if (rating >= 10) {
    return {
      label: 'High',
      classes: 'bg-orange-100 border-orange-300 text-orange-950',
    };
  }
  if (rating >= 5) {
    return {
      label: 'Med',
      classes: 'bg-amber-50 border-amber-300 text-amber-950',
    };
  }
  return {
    label: 'Low',
    classes: 'bg-emerald-50 border-emerald-300 text-emerald-950',
  };
}

export function RiskHeatMap({ risks, selectedCell, onSelectCell }: RiskHeatMapProps) {
  const activeRisks = risks.filter((r) => r.status !== 'rejected');

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">
          5&times;5 Risk Heat Map (Likelihood &times; Impact)
        </h2>
        {selectedCell && (
          <button
            type="button"
            onClick={() => onSelectCell(null)}
            className="text-xs font-medium text-blue-700 underline hover:text-blue-900"
          >
            Clear filter (L{selectedCell.likelihood} &times; I{selectedCell.impact})
          </button>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="border-collapse w-full max-w-md text-xs">
          <caption className="sr-only">
            5 by 5 risk heat map. Rows are Likelihood 5 to 1; columns are Impact 1 to 5. Select a
            cell to filter risks.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="p-1.5 text-left text-slate-600 font-medium">
                L \ I
              </th>
              {[1, 2, 3, 4, 5].map((imp) => (
                <th key={imp} scope="col" className="p-1.5 text-center text-slate-700 font-semibold">
                  Impact {imp}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[5, 4, 3, 2, 1].map((lik) => (
              <tr key={lik}>
                <th scope="row" className="p-1.5 text-left text-slate-700 font-semibold">
                  L{lik}
                </th>
                {[1, 2, 3, 4, 5].map((imp) => {
                  const rating = lik * imp;
                  const band = getBand(rating);
                  const count = activeRisks.filter(
                    (r) => r.likelihood === lik && r.impact === imp
                  ).length;
                  const isSelected =
                    selectedCell?.likelihood === lik && selectedCell?.impact === imp;

                  return (
                    <td key={imp} className="p-1">
                      <button
                        type="button"
                        onClick={() =>
                          onSelectCell(isSelected ? null : { likelihood: lik, impact: imp })
                        }
                        aria-pressed={isSelected}
                        aria-label={`Likelihood ${lik}, Impact ${imp}, Rating ${rating} (${band.label}), ${count} active risks`}
                        className={`w-full min-h-[48px] rounded-lg border px-1.5 py-1 flex flex-col items-center justify-center transition-all ${
                          band.classes
                        } ${isSelected ? 'ring-2 ring-blue-600 ring-offset-1' : 'hover:opacity-90'}`}
                      >
                        <span className="font-bold">
                          {rating} · {band.label}
                        </span>
                        {count > 0 && (
                          <span className="mt-0.5 inline-flex items-center px-1.5 py-0.2 rounded-full bg-slate-900 text-white text-[10px] font-bold">
                            {count} {count === 1 ? 'risk' : 'risks'}
                          </span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
