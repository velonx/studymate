import clsx from "clsx";
import { useEffect, useRef, useState } from "react";

export interface Bar {
  key: string;
  label: string; // axis label (may be empty to skip)
  value: number;
  detail: string; // tooltip / table title, e.g. "Mon 3 Nov"
  valueText: string; // formatted value, e.g. "1h 30m"
  highlight?: boolean; // e.g. today
}

const PAD = { top: 12, right: 4, bottom: 22, left: 40 };
const MAX_BAR = 24;
const GAP = 2;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function niceMax(max: number, unit: number): number {
  if (max <= 0) return unit;
  const steps = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100];
  const raw = max / unit;
  const step = steps.find((s) => s >= raw / 3) ?? Math.ceil(raw / 3);
  return Math.ceil(raw / step) * step * unit;
}

/** Rounded data-end (4px), square at the baseline. */
function barPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/**
 * Single-series column chart. One hue (the theme accent), no legend: the card title
 * names the series. Every bar has a hover/focus tooltip, and a table view carries
 * the same values for anyone who can't use the chart.
 */
export function BarChart({
  bars,
  height = 200,
  title,
  formatTick,
  tickUnit = 60,
}: {
  bars: Bar[];
  height?: number;
  title: string;
  formatTick: (v: number) => string;
  tickUnit?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);

  const max = niceMax(Math.max(0, ...bars.map((b) => b.value)), tickUnit);
  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;
  const slot = bars.length ? innerW / bars.length : 0;
  const barW = Math.max(1, Math.min(MAX_BAR, slot - GAP));
  const ticks = [0, max / 3, (2 * max) / 3, max];
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  // Thin out axis labels so they never collide.
  const labelEvery = Math.max(1, Math.ceil(36 / Math.max(slot, 1)));
  const activeBar = active !== null ? bars[active] : null;

  return (
    <figure className="space-y-2">
      <div className="flex justify-end">
        <button type="button" onClick={() => setAsTable((t) => !t)} aria-pressed={asTable} className="rounded-full px-2.5 py-1 text-xs font-semibold text-muted hover:bg-panel hover:text-ink">
          {asTable ? "Show chart" : "Show as table"}
        </button>
      </div>
      {asTable ? (
        <div className="max-h-72 overflow-y-auto rounded-xl border-[1.5px] border-hairline">
          <table className="w-full text-sm">
            <caption className="sr-only">{title}</caption>
            <tbody>
              {bars.map((b) => (
                <tr key={b.key} className="border-b border-hairline last:border-0">
                  <th scope="row" className="px-3 py-1.5 text-left font-normal text-muted">{b.detail}</th>
                  <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{b.valueText}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={ref} className="relative" onPointerLeave={() => setActive(null)}>
          {width > 0 && (
            <svg width={width} height={height} role="img" aria-label={title} className="block overflow-visible">
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--hairline)" strokeWidth={1} />
                  <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={10} fill="var(--muted)">{formatTick(t)}</text>
                </g>
              ))}
              {bars.map((b, i) => {
                const cx = PAD.left + slot * i + slot / 2;
                const h = (b.value / max) * innerH;
                return (
                  <g key={b.key}>
                    {h > 0 && (
                      <path d={barPath(cx - barW / 2, y(b.value), barW, h)} fill="var(--accent)" opacity={active === null || active === i ? 1 : 0.45} />
                    )}
                    {b.highlight && <circle cx={cx} cy={PAD.top + innerH + 4} r={2} fill="var(--ink)" />}
                    {b.label && i % labelEvery === 0 && (
                      <text x={cx} y={height - 4} textAnchor="middle" fontSize={10} fill={b.highlight ? "var(--ink)" : "var(--muted)"} fontWeight={b.highlight ? 700 : 400}>
                        {b.label}
                      </text>
                    )}
                    {/* Hit target spans the whole slot, larger than the bar. */}
                    <rect
                      x={PAD.left + slot * i}
                      y={PAD.top}
                      width={slot}
                      height={innerH}
                      fill="transparent"
                      tabIndex={0}
                      aria-label={`${b.detail}: ${b.valueText}`}
                      onPointerMove={() => setActive(i)}
                      onFocus={() => setActive(i)}
                      onBlur={() => setActive(null)}
                      className="cursor-default outline-none"
                    />
                  </g>
                );
              })}
            </svg>
          )}
          {activeBar && active !== null && (
            <div
              role="status"
              className={clsx("pointer-events-none absolute top-0 z-10 rounded-xl border-[1.5px] border-line bg-surface px-3 py-1.5 text-xs shadow-[0_2px_0_var(--line)]")}
              style={{
                left: Math.min(Math.max(PAD.left + slot * active + slot / 2, 60), Math.max(60, width - 60)),
                transform: "translateX(-50%)",
              }}
            >
              <p className="font-bold tabular-nums">{activeBar.valueText}</p>
              <p className="whitespace-nowrap text-muted">{activeBar.detail}</p>
            </div>
          )}
        </div>
      )}
    </figure>
  );
}
