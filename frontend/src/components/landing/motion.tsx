// Motion pieces for the landing page. Every one of them is still for people who ask for reduced motion.
import { useEffect, useRef, useState, type CSSProperties } from "react";

export const poster = "font-['Bricolage_Grotesque',Outfit,system-ui,sans-serif] font-extrabold uppercase [font-stretch:75%] tracking-[-0.01em]";

export function prefersStill(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** How far an element has travelled through the viewport, 0 → 1, updated on scroll. */
export function useScrollProgress<T extends HTMLElement>(start = 0.85, end = 0.25) {
  const ref = useRef<T>(null);
  const [progress, setProgress] = useState(() => (prefersStill() ? 1 : 0));
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersStill()) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      setProgress(Math.min(1, Math.max(0, (vh * start - r.top) / (r.height + vh * (start - end)))));
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); if (frame) cancelAnimationFrame(frame); };
  }, [start, end]);
  return [ref, progress] as const;
}

/** Opening curtain: the StudyMate book is drawn line by line, then the curtain closes in a circle. Once per visit. */
export function IntroCurtain({ onDone }: { onDone: () => void }) {
  const [show] = useState(() => {
    if (prefersStill()) return false;
    try { return !sessionStorage.getItem("sm-intro"); } catch { return true; /* storage blocked: just play it */ }
  });
  const [gone, setGone] = useState(!show);
  useEffect(() => {
    if (!show) { onDone(); return; }
    try { sessionStorage.setItem("sm-intro", "1"); } catch { /* ignore */ }
    const t = setTimeout(() => { setGone(true); onDone(); }, 2100);
    return () => clearTimeout(t);
  }, [show, onDone]);
  if (gone) return null;
  const line: CSSProperties = { strokeDasharray: 1, strokeDashoffset: 1, animation: "sm-draw 1s cubic-bezier(.6,0,.2,1) .1s forwards" };
  return (
    <div aria-hidden className="fixed inset-0 z-[60] grid place-items-center bg-cream [animation:sm-iris_.75s_1.25s_cubic-bezier(.7,0,.2,1)_forwards]">
      <svg viewBox="0 0 64 64" className="h-28 w-28 text-accent" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <path pathLength={1} style={line} d="M14 22c8-4 13-4 18 1 5-5 10-5 18-1v24c-8-4-13-4-18 1-5-5-10-5-18-1z" />
        <path pathLength={1} style={{ ...line, animationDelay: ".7s", animationDuration: ".4s" }} d="M32 23v24" />
      </svg>
    </div>
  );
}

/** A thick hand-drawn line that draws itself in, like the loops on two26.studio. */
export function DrawnLine({ d, viewBox, className = "", width = 26, delay = 0, duration = 1.6, progress }: {
  d: string; viewBox: string; className?: string; width?: number; delay?: number; duration?: number; progress?: number;
}) {
  const style: CSSProperties = progress === undefined
    ? { strokeDasharray: 1, strokeDashoffset: 1, animation: `sm-draw ${duration}s cubic-bezier(.6,0,.2,1) ${delay}s forwards` }
    : { strokeDasharray: 1, strokeDashoffset: 1 - progress };
  return (
    <svg aria-hidden viewBox={viewBox} className={className} fill="none">
      <path pathLength={1} d={d} stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" style={style} />
    </svg>
  );
}

/** A band of text running along a curve, scrolling sideways. */
export function CurvedMarquee({ items }: { items: string[] }) {
  const text = useRef<SVGTextPathElement>(null);
  useEffect(() => {
    if (prefersStill()) return;
    let frame = 0;
    const startedAt = performance.now();
    const tick = (now: number) => {
      const offset = -(((now - startedAt) / 60000) % 1) * 50; // one phrase-set every minute
      text.current?.setAttribute("startOffset", `${offset}%`);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  const phrase = items.map((t) => `${t.toUpperCase()}  •  `).join("");
  return (
    <svg aria-hidden viewBox="0 0 1440 260" preserveAspectRatio="none" className="block h-[clamp(7rem,16vw,15rem)] w-full">
      <path id="sm-band" d="M-40 230 C 380 40, 1060 40, 1480 230" fill="none" />
      <use href="#sm-band" stroke="var(--accent)" strokeWidth="104" fill="none" />
      <text className={poster} fill="var(--on-accent)" fontSize="56" dy="20">
        <textPath ref={text} href="#sm-band" startOffset="0%">{phrase.repeat(6)}</textPath>
      </text>
    </svg>
  );
}

/** Words that fill in one by one as you scroll past them. */
export function ScrollReveal({ text, className = "" }: { text: string; className?: string }) {
  const [ref, progress] = useScrollProgress<HTMLParagraphElement>(0.85, 0.35);
  const words = text.split(" ");
  const at = progress * (words.length + 4);
  return (
    <p ref={ref} className={className}>
      {words.map((w, i) => (
        <span key={i} className={`transition-colors duration-200 ${i < at - 4 ? "text-ink" : i < at ? "text-accent" : "text-accent/25"}`}>{w} </span>
      ))}
    </p>
  );
}
