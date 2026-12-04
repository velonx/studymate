// "What's inside": one winding line that draws itself as you scroll, with each feature sitting on it,
// the way two26.studio lays out its services.
import type { LucideIcon } from "lucide-react";
import { poster, useScrollProgress } from "./motion";
import { arcLengths, toPath, withLoops, type Pt } from "./lineMath";

/** x: where on the line it sits (0–1000). pill: which side its description hangs. loop: tie a loop after it, swinging that way. */
export type PathFeature = { first: string; second: string; icon: LucideIcon; text: string; x: number; pill?: "left" | "right"; loop?: 1 | -1 };

const W = 1000;
const STEP = 330;
const TOP = 230;

/**
 * Dense points along the line. Between two stops it's one S-curve that leaves and arrives heading straight
 * down, so the line passes vertically through each sticker (clear of the words beside it) with no wiggles.
 */
function sampleSmooth(pts: Pt[], perSegment = 160): Pt[] {
  const out: Pt[] = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i], p2 = pts[i + 1];
    const pull = (p2[1] - p1[1]) * 0.5;
    const c1: Pt = [p1[0], p1[1] + pull];
    const c2: Pt = [p2[0], p2[1] - pull];
    for (let k = 1; k <= perSegment; k++) {
      const t = k / perSegment, u = 1 - t;
      const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t;
      out.push([a * p1[0] + b * c1[0] + c * c2[0] + e * p2[0], a * p1[1] + b * c1[1] + c * c2[1] + e * p2[1]]);
    }
  }
  return out;
}

export function FeaturePath({ features }: { features: PathFeature[] }) {
  const H = TOP * 2 + STEP * (features.length - 1);
  const stops = features.map((f, i) => [f.x, TOP + i * STEP] as Pt);
  // Lead in from the top-right corner and leave towards the bottom-left. The loops sit between features,
  // so every feature's sticker still lands exactly on the line.
  const base = sampleSmooth([[W - 10, 30], ...stops, [10, H - 10]]);
  const len = arcLengths(base);
  const stopAt = stops.map((s) => len[base.reduce((best, p, i) => (Math.hypot(p[0] - s[0], p[1] - s[1]) < Math.hypot(base[best][0] - s[0], base[best][1] - s[1]) ? i : best), 0)]);
  const between = (i: number) => stopAt[i] + (stopAt[i + 1] - stopAt[i]) * 0.55;
  const d = toPath(withLoops(base, features.flatMap((f, i) => (f.loop && i < features.length - 1 ? [{ at: between(i), side: f.loop }] : []))));

  const [ref, progress] = useScrollProgress<HTMLDivElement>(0.6, 0.4);

  return (
    <>
      {/* Wide screens: the winding line */}
      <div ref={ref} className="relative mx-auto hidden w-full max-w-6xl [container-type:inline-size] md:block" style={{ aspectRatio: `${W} / ${H}` }}>
        <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" fill="none">
          <path d={d} stroke="var(--accent)" strokeOpacity={0.18} strokeWidth={20} strokeLinecap="round" />
          <path d={d} pathLength={1} stroke="var(--accent)" strokeWidth={20} strokeLinecap="round" style={{ strokeDasharray: 1, strokeDashoffset: 1 - progress }} />
          <circle cx={W - 10} cy={30} r={16} fill="var(--accent)" stroke="var(--ink)" strokeWidth={4} />
        </svg>
        <ol>
          {features.map((f, i) => {
            // Hang the description on the side the line isn't heading to next.
            const pill = f.pill ?? ((features[i + 1]?.x ?? 0) > f.x ? "left" : "right");
            const on = progress >= (TOP + i * STEP - 120) / H;
            return (
              <li key={f.first + f.second} className="absolute" style={{ left: `${(f.x / W) * 100}%`, top: `${((TOP + i * STEP) / H) * 100}%` }}>
                <div className={`relative transition duration-500 ${on ? "scale-100 opacity-100" : "scale-75 opacity-0"}`}>
                  <span className="absolute left-0 top-0 z-10 grid h-[5.1cqw] w-[5.1cqw] -translate-x-1/2 -translate-y-1/2 rotate-[-8deg] place-items-center rounded-2xl border-[3px] border-ink bg-sun text-ink shadow-[4px_4px_0_var(--ink)]">
                    <f.icon className="h-1/2 w-1/2" strokeWidth={2.4} aria-hidden />
                  </span>
                  <h3 className={`${poster} contents text-[5.35cqw] leading-none text-accent`}>
                    <span aria-hidden className="absolute right-[3.5cqw] top-0 -translate-y-1/2 whitespace-nowrap">{f.first}</span>
                    <span aria-hidden className="absolute left-[3.5cqw] top-0 -translate-y-1/2 whitespace-nowrap">{f.second}</span>
                    <span className="sr-only">{`${f.first} ${f.second}`}</span>
                  </h3>
                  <p className={`absolute top-[3.1cqw] w-[22cqw] rounded-[1.4rem] ${pill === "left" ? "right-[3.7cqw] rotate-[3deg]" : "left-[3.7cqw] rotate-[-3deg]"} border-2 border-accent bg-cream px-[1.5cqw] py-[0.9cqw] text-[max(0.72rem,1.18cqw)] font-semibold leading-snug text-accent`}>
                    {f.text}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Phones: the same features down a line that fills as you scroll */}
      <MobileFeatures features={features} />
    </>
  );
}

function MobileFeatures({ features }: { features: PathFeature[] }) {
  const [ref, progress] = useScrollProgress<HTMLOListElement>(0.7, 0.5);
  return (
    <ol ref={ref} className="relative space-y-10 pl-12 md:hidden">
      <span aria-hidden className="absolute bottom-2 left-[1.05rem] top-2 w-2.5 rounded-full bg-accent/20" />
      <span aria-hidden className="absolute left-[1.05rem] top-2 w-2.5 rounded-full bg-accent" style={{ height: `calc(${progress * 100}% - 1rem)` }} />
      {features.map((f) => (
        <li key={f.first + f.second} className="relative">
          <span className="absolute -left-12 top-0 grid h-11 w-11 rotate-[-8deg] place-items-center rounded-xl border-[2.5px] border-ink bg-sun shadow-[3px_3px_0_var(--ink)]">
            <f.icon size={20} strokeWidth={2.4} aria-hidden />
          </span>
          <h3 className={`${poster} text-[2.4rem] leading-[0.9] text-accent`}>{f.first} {f.second}</h3>
          <p className="mt-3 inline-block rotate-[-2deg] rounded-[1.2rem] border-2 border-accent bg-cream px-4 py-2 text-sm font-semibold text-accent">{f.text}</p>
        </li>
      ))}
    </ol>
  );
}
