import { FitDimension } from '../schema/assessment';

interface RadarChartProps {
  dimensions: FitDimension[];
}

const SHORT_LABELS: Record<string, string> = {
  task_variability: 'Variability',
  multi_step_tools: 'Multi-step',
  data_readiness: 'Data',
  error_reversibility: 'Reversibility',
  decision_stakes: 'Low Stakes',
  oversight_feasibility: 'Oversight',
  measurable_outcomes: 'Measurable',
  regulatory_exposure: 'Low Reg Risk',
  integration_readiness: 'Integration',
};

export function RadarChart({ dimensions }: RadarChartProps) {
  const size = 340;
  const cx = size / 2;
  const cy = size / 2;
  const maxRadius = 110;
  const levels = [1, 2, 3, 4];
  const count = dimensions.length || 9;

  const pointAt = (index: number, value: number) => {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    const r = (value / 4) * maxRadius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const polygonPoints = dimensions
    .map((d, idx) => {
      const { x, y } = pointAt(idx, d.score);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <figure className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[340px] h-auto"
        role="img"
        aria-labelledby="radar-title radar-desc"
      >
        <title id="radar-title">Agentic Fit 9-Dimension Radar Chart</title>
        <desc id="radar-desc">
          {dimensions.map((d) => `${d.label}: ${d.score} out of 4`).join('; ')}
        </desc>

        {levels.map((lvl) => {
          const pts = Array.from({ length: count }, (_, idx) => {
            const { x, y } = pointAt(idx, lvl);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={lvl}
              points={pts}
              fill="none"
              stroke="#cbd5e1"
              strokeWidth={lvl === 4 ? 1.5 : 1}
              strokeDasharray={lvl < 4 ? '3 3' : undefined}
            />
          );
        })}

        {dimensions.map((d, idx) => {
          const outer = pointAt(idx, 4);
          const labelPt = pointAt(idx, 4.95);
          return (
            <g key={d.key}>
              <line
                x1={cx}
                y1={cy}
                x2={outer.x}
                y2={outer.y}
                stroke="#cbd5e1"
                strokeWidth="1"
              />
              <text
                x={labelPt.x}
                y={labelPt.y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-slate-700 text-[10px] font-medium"
              >
                {SHORT_LABELS[d.key] ?? d.key} ({d.score})
              </text>
            </g>
          );
        })}

        {dimensions.length > 0 && (
          <polygon
            points={polygonPoints}
            fill="rgba(37, 99, 235, 0.22)"
            stroke="#2563eb"
            strokeWidth="2.5"
          />
        )}

        {dimensions.map((d, idx) => {
          const pt = pointAt(idx, d.score);
          return <circle key={d.key} cx={pt.x} cy={pt.y} r="4" fill="#1d4ed8" />;
        })}
      </svg>
    </figure>
  );
}
