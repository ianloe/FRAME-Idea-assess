interface CompletenessRingProps {
  percent: number;
  size?: number;
  label: string;
}

export function CompletenessRing({ percent, size = 48, label }: CompletenessRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const stroke = 5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="inline-flex items-center gap-2" role="img" aria-label={`${label}: ${clamped}% complete`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={clamped === 100 ? '#059669' : '#2563eb'}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="text-xs font-bold text-slate-800 tabular-nums">{clamped}%</span>
    </div>
  );
}
