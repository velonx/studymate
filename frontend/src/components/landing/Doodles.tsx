// Small hand-drawn marks for the landing page. Decorative only, so they're hidden from screen readers.
type P = { className?: string };
const base = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export function Sparkle({ className }: P) {
  return <svg aria-hidden viewBox="0 0 32 32" className={className}><path {...base} d="M16 3c1 7 3 10 13 13-10 3-12 6-13 13-1-7-3-10-13-13C13 13 15 10 16 3z" /></svg>;
}

export function Squiggle({ className }: P) {
  return <svg aria-hidden viewBox="0 0 80 14" className={className}><path {...base} d="M2 8c6-8 10 6 16-1s10 6 16-1 10 6 16-1 10 6 16-1 8 4 12 0" /></svg>;
}

export function Burst({ className }: P) {
  return <svg aria-hidden viewBox="0 0 40 40" className={className}><path {...base} d="M20 4v8M20 28v8M4 20h8M28 20h8M9 9l5 5M26 26l5 5M31 9l-5 5M14 26l-5 5" /></svg>;
}

/** A curly arrow pointing right. */
export function Arrow({ className }: P) {
  return <svg aria-hidden viewBox="0 0 60 30" className={className}><path {...base} d="M3 20c14-14 30-14 50-4M44 8l9 8-11 4" /></svg>;
}

/** A curly arrow pointing down and left, for margin notes. */
export function NoteArrow({ className }: P) {
  return <svg aria-hidden viewBox="0 0 50 50" className={className}><path {...base} d="M44 4C34 6 14 12 8 40M8 40l-1-12M8 40l11-6" /></svg>;
}

export function PaperPlane({ className }: P) {
  return (
    <svg aria-hidden viewBox="0 0 140 70" className={className}>
      <path {...base} strokeDasharray="4 6" d="M2 62c20 4 36-10 44-26 8-14 22-14 34-8" />
      <path {...base} d="M84 26l46-20-18 44-12-14-12 6 2-14 36-30-30 24z" />
    </svg>
  );
}

export function Plant({ className }: P) {
  return (
    <svg aria-hidden viewBox="0 0 60 70" className={className}>
      <path {...base} d="M30 68V30M30 44c-12-2-18-10-18-20 12 0 18 8 18 20zM30 36c10-2 16-10 16-20-11 0-16 8-16 20zM30 52c-9 0-14-6-15-14 9 0 14 5 15 14z" />
    </svg>
  );
}

/** Mountain with a flag on top, for the closing call to action. */
export function MountainFlag({ className }: P) {
  return (
    <svg aria-hidden viewBox="0 0 160 100" className={className}>
      <path {...base} strokeWidth={2.5} d="M4 92l46-62 22 28 18-22 62 56z" />
      <path {...base} strokeWidth={2.5} d="M72 58l-6-8M90 36l-8 10" />
      <path {...base} strokeWidth={2.5} d="M90 36V8M90 8l22 8-22 8" fill="var(--accent)" />
      <path {...base} strokeDasharray="3 6" d="M20 98c30-8 50 0 70-14" />
    </svg>
  );
}

/** A little hand-drawn heart. */
export function Heart({ className }: P) {
  return <svg aria-hidden viewBox="0 0 24 22" className={className}><path {...base} d="M12 20C4 14 2 9 4 5c3-4 7-1 8 2 1-3 5-6 8-2 2 4 0 9-8 15z" /></svg>;
}
