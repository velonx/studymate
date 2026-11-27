export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2.5 w-full overflow-hidden rounded-full border-[1.5px] border-line bg-surface"
    >
      <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${value}%` }} />
    </div>
  );
}

export function Ring({ value, size = 120, label }: { value: number; size?: number; label: string }) {
  const r = (size - 22) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label}: ${value}%`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--tint-peach)" strokeWidth={16} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={16}
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.min(value, 100) / 100)}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: "stroke-dashoffset .6s" }}
      />
      <circle cx={size / 2} cy={size / 2} r={r - 9} fill="none" stroke="var(--line)" strokeWidth={1.5} />
      <circle cx={size / 2} cy={size / 2} r={r + 9} fill="none" stroke="var(--line)" strokeWidth={1.5} />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" fill="var(--ink)" fontWeight={700} fontSize={size / 5}>
        {value}%
      </text>
    </svg>
  );
}
