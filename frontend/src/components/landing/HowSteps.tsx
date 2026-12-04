// "How it works": four steps hung on one drawn line that fills in as you scroll,
// each with a tiny picture of what you'll see. Staggered up and down on wide screens, stacked on phones.
import { Check, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { poster, useScrollProgress } from "./motion";

export type Step = { title: string; text: string; icon: LucideIcon; tone: string; art: ReactNode };

const W = 1200;
const H = 700;
const XS = [150, 450, 750, 1050];
const YS = [150, 330, 150, 330];
const PATH = `M-20 330 C 40 330 60 150 ${XS[0]} ${YS[0]} S 380 330 ${XS[1]} ${YS[1]} S 680 150 ${XS[2]} ${YS[2]} S 980 330 ${XS[3]} ${YS[3]} S 1190 150 1240 150`;

export function StepArt({ i }: { i: number }) {
  const chip = "rounded-full border-2 border-ink px-2.5 py-0.5 text-[0.7rem] font-bold";
  if (i === 0) return (
    <div className="space-y-2">
      <div className="rounded-xl border-2 border-ink bg-surface px-3 py-2 text-xs font-semibold text-muted">you@school.in</div>
      <div className="rounded-xl bg-ink px-3 py-2 text-center text-xs font-bold text-surface">Create account</div>
    </div>
  );
  if (i === 1) return (
    <div className="flex flex-wrap gap-1.5">
      {["Physics", "Maths", "Chemistry"].map((s) => <span key={s} className={`${chip} bg-surface`}>{s}</span>)}
      <span className={`${chip} bg-ink text-surface`}>Exam date</span>
    </div>
  );
  if (i === 2) return (
    <div className="space-y-1.5 text-[0.7rem] font-bold">
      {["Mon · Paging", "Tue · Deadlocks", "Wed · Mock test"].map((r) => <div key={r} className="rounded-lg border-2 border-ink bg-surface px-2.5 py-1">{r}</div>)}
      <div className="rounded-lg bg-accent px-2.5 py-1 text-center text-on-accent">Approve plan</div>
    </div>
  );
  return (
    <div className="space-y-2 text-[0.7rem] font-bold">
      {["Revise paging", "Mock test: DBMS"].map((t) => (
        <div key={t} className="flex items-center gap-2"><span className="grid h-4 w-4 place-items-center rounded border-2 border-ink bg-accent text-on-accent"><Check size={10} strokeWidth={4} /></span><span className="line-through opacity-50">{t}</span></div>
      ))}
      <div className="h-2.5 overflow-hidden rounded-full border-2 border-ink bg-surface"><div className="h-full w-2/3 bg-accent" /></div>
    </div>
  );
}

export function HowSteps({ steps }: { steps: Step[] }) {
  const [ref, progress] = useScrollProgress<HTMLDivElement>(0.85, 0.6);
  const [mref, mprogress] = useScrollProgress<HTMLOListElement>(0.7, 0.4);

  return (
    <>
      {/* Wide screens */}
      <div ref={ref} className="relative mx-auto hidden w-full [container-type:inline-size] lg:block" style={{ aspectRatio: `${W} / ${H}` }}>
        <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" fill="none">
          <path d={PATH} stroke="var(--accent)" strokeOpacity={0.18} strokeWidth={18} strokeLinecap="round" />
          <path d={PATH} pathLength={1} stroke="var(--accent)" strokeWidth={18} strokeLinecap="round" style={{ strokeDasharray: 1, strokeDashoffset: 1 - progress }} />
        </svg>
        <ol>
          {steps.map((s, i) => {
            const on = progress >= (XS[i] - 200) / W;
            return (
              <li key={s.title} className="absolute w-[22cqw] -translate-x-1/2" style={{ left: `${(XS[i] / W) * 100}%`, top: `${(YS[i] / H) * 100}%` }}>
                <div className={`transition duration-500 ${on ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`}>
                  <span className={`${poster} absolute left-1/2 top-0 z-10 grid h-[6.4cqw] w-[6.4cqw] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-ink bg-accent text-[3.4cqw] leading-none text-on-accent shadow-[4px_4px_0_var(--ink)]`} aria-hidden>{i + 1}</span>
                  <article className={`${s.tone} mt-0 rounded-[1.5rem] border-[3px] border-ink px-[1.6cqw] pb-[1.8cqw] pt-[4.6cqw] shadow-[6px_6px_0_var(--ink)] transition hover:-translate-y-1 ${i % 2 ? "rotate-[1.5deg]" : "rotate-[-1.5deg]"} hover:rotate-0`}>
                    <div className="flex items-center gap-2"><s.icon size={22} strokeWidth={2.4} aria-hidden /><h3 className={`${poster} text-[2.1cqw] leading-none`}><span className="sr-only">Step {i + 1}: </span>{s.title}</h3></div>
                    <p className="mt-2 text-[max(0.78rem,1.15cqw)] font-medium leading-snug">{s.text}</p>
                    <div className="mt-3 rounded-xl bg-cream/70 p-2.5">{s.art}</div>
                  </article>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Phones and tablets */}
      <ol ref={mref} className="relative space-y-8 pl-14 lg:hidden">
        <span aria-hidden className="absolute bottom-3 left-[1.15rem] top-3 w-2.5 rounded-full bg-accent/20" />
        <span aria-hidden className="absolute left-[1.15rem] top-3 w-2.5 rounded-full bg-accent" style={{ height: `calc(${mprogress * 100}% - 1.5rem)` }} />
        {steps.map((s, i) => (
          <li key={s.title} className="relative">
            <span className={`${poster} absolute -left-14 top-0 grid h-12 w-12 place-items-center rounded-full border-[3px] border-ink bg-accent text-2xl leading-none text-on-accent shadow-[3px_3px_0_var(--ink)]`} aria-hidden>{i + 1}</span>
            <article className={`${s.tone} rounded-[1.5rem] border-[3px] border-ink p-5 shadow-[5px_5px_0_var(--ink)]`}>
              <div className="flex items-center gap-2"><s.icon size={22} strokeWidth={2.4} aria-hidden /><h3 className={`${poster} text-3xl leading-none`}><span className="sr-only">Step {i + 1}: </span>{s.title}</h3></div>
              <p className="mt-2 text-sm font-medium">{s.text}</p>
              <div className="mt-3 rounded-xl bg-cream/70 p-3">{s.art}</div>
            </article>
          </li>
        ))}
      </ol>
    </>
  );
}
