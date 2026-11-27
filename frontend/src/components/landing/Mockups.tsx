import clsx from "clsx";
import { Check, Flame } from "lucide-react";
import type { ReactNode } from "react";

// Illustrations of StudyMate's screens, drawn from the app's own styles. They're pictures, not live data,
// so they're hidden from screen readers and the page says so in a caption.

const NAV = ["Home", "Planner", "Calendar", "Syllabus", "Notes", "Mistakes", "Analytics"];
const SCHEDULE: [string, string, string][] = [
  ["06:00", "Mathematics", "#FFD66B"],
  ["09:00", "Physics", "#BFD8FF"],
  ["15:00", "Chemistry", "#FFB4A8"],
  ["18:30", "English", "#C9E7C4"],
];
const BARS = [40, 65, 50, 85, 60, 95, 45];

function Frame({ children, className }: { children: ReactNode; className?: string }) {
  return <div aria-hidden className={clsx("select-none", className)}>{children}</div>;
}

export function LaptopMock({ view = "home", className }: { view?: "home" | "stats"; className?: string }) {
  return (
    <Frame className={clsx("w-full", className)}>
      <div className="rounded-2xl border-2 border-line bg-surface p-1.5 shadow-[0_3px_0_var(--line)]">
        <div className="flex h-[15rem] overflow-hidden rounded-xl border border-hairline bg-surface text-[8px] leading-tight sm:h-[17rem] sm:text-[9px]">
          <div className="hidden w-[24%] shrink-0 flex-col gap-1 border-r border-hairline bg-cream p-2 sm:flex">
            <div className="mb-1.5 flex items-center gap-1 font-bold"><span className="h-3 w-3 rounded bg-sun ring-1 ring-line" /> StudyMate</div>
            {NAV.map((n, i) => (
              <div key={n} className={clsx("flex items-center gap-1.5 rounded-md px-1.5 py-1", i === (view === "home" ? 0 : 6) && "bg-nav-active font-semibold")}>
                <span className="h-2 w-2 rounded-sm border border-line/70" /> {n}
              </div>
            ))}
          </div>
          <div className="min-w-0 flex-1 space-y-2 p-2.5">
            {view === "home" ? (
              <>
                <div>
                  <p className="font-display text-[11px] font-bold sm:text-xs">Good morning!</p>
                  <p className="text-muted">Small steps every day lead to big results.</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-hairline p-2">
                    <p className="text-muted">Today's progress</p>
                    <p className="font-bold">4 / 6 tasks</p>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-panel"><div className="h-full w-2/3 rounded-full bg-accent" /></div>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-lg border border-hairline p-2">
                    <Flame size={16} className="text-accent" />
                    <div><p className="text-muted">Study streak</p><p className="font-bold">12 days</p></div>
                  </div>
                </div>
                <div className="rounded-lg border border-hairline p-2">
                  <p className="mb-1 font-semibold">Today's schedule</p>
                  {SCHEDULE.map(([t, s, c]) => (
                    <div key={t} className="flex items-center gap-1.5 py-0.5"><span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} /><span className="w-8 text-muted">{t}</span>{s}</div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <p className="font-display text-[11px] font-bold sm:text-xs">Weekly study hours</p>
                <div className="flex h-20 items-end gap-1.5 rounded-lg border border-hairline p-2">
                  {BARS.map((h, i) => <div key={i} className={clsx("flex-1 rounded-t", i === 5 ? "bg-accent" : "bg-peach")} style={{ height: `${h}%` }} />)}
                </div>
                <p className="font-semibold">Subject progress</p>
                {[["Mathematics", 72, "#FFD66B"], ["Physics", 58, "#BFD8FF"], ["Chemistry", 46, "#FFB4A8"]].map(([n, v, c]) => (
                  <div key={n as string} className="flex items-center gap-1.5">
                    <span className="w-14 shrink-0 truncate">{n}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel"><div className="h-full rounded-full" style={{ width: `${v}%`, background: c as string }} /></div>
                    <span className="w-5 text-right text-muted">{v}%</span>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </div>
      <div className="mx-auto -mt-px h-2 w-[104%] -translate-x-[2%] rounded-b-xl border-2 border-t-0 border-line bg-panel" />
    </Frame>
  );
}

export function PhoneMock({ className }: { className?: string }) {
  const tasks: [string, string, boolean][] = [["Mathematics", "Chapter 3 · 1.5 hours", true], ["Physics", "Numericals · 1 hour", true], ["English", "Grammar · 45 min", false], ["Chemistry", "Organic · 2 hours", false]];
  return (
    <Frame className={className}>
      <div className="w-[7.25rem] rounded-[1.5rem] border-2 border-line bg-surface p-1.5 shadow-[0_3px_0_var(--line)] sm:w-36">
        <div className="rounded-[1.1rem] border border-hairline bg-surface px-2 pb-2 pt-3 text-[8px] leading-tight">
          <div className="mx-auto mb-2 h-1 w-8 rounded-full bg-line/70" />
          <p className="font-display text-xs font-bold">Today</p>
          <p className="mb-2 text-muted">Keep going!</p>
          <div className="space-y-1.5">
            {tasks.map(([t, s, done]) => (
              <div key={t} className="flex items-center gap-1.5 rounded-lg border border-hairline p-1.5">
                <span className={clsx("grid h-3 w-3 shrink-0 place-items-center rounded-full border border-line", done && "bg-accent text-on-accent")}>{done && <Check size={8} strokeWidth={4} />}</span>
                <span className="min-w-0"><span className="block truncate font-semibold">{t}</span><span className="block truncate text-muted">{s}</span></span>
              </div>
            ))}
          </div>
          <div className="mt-2.5 flex justify-around border-t border-hairline pt-1.5">
            {[0, 1, 2, 3].map((i) => <span key={i} className={clsx("h-2.5 w-2.5 rounded-sm border border-line/70", i === 0 && "bg-sun")} />)}
          </div>
        </div>
      </div>
    </Frame>
  );
}

export function StickyNote({ className }: { className?: string }) {
  return (
    <div aria-hidden className={clsx("w-28 rotate-6 bg-sun p-3 font-hand text-sm font-bold leading-tight shadow-[2px_4px_0_rgba(0,0,0,.18)]", className)}>
      Better days ahead <span className="font-normal">:)</span>
    </div>
  );
}

function Mini({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <Frame className={clsx("rounded-2xl border-[1.5px] border-line bg-surface p-3 text-[10px] leading-tight shadow-[0_2px_0_var(--line)]", className)}>
      <p className="mb-2 font-display text-xs font-bold">{title}</p>
      {children}
    </Frame>
  );
}

const TINTS = ["bg-cream", "bg-sky", "bg-sun", "bg-rose", "bg-peach"];
export function WeeklyPlannerMock({ className }: { className?: string }) {
  return (
    <Mini title="Weekly planner" className={className}>
      <div className="grid grid-cols-5 gap-1 text-center text-muted">
        {["Mon", "Tue", "Wed", "Thu", "Fri"].map((d) => <span key={d}>{d}</span>)}
        {Array.from({ length: 15 }, (_, i) => <span key={i} className={clsx("h-4 rounded", (i * 7) % 4 === 1 ? "bg-panel" : TINTS[(i * 3) % TINTS.length])} />)}
      </div>
    </Mini>
  );
}

export function NotesMock({ className }: { className?: string }) {
  return (
    <Mini title="Notes" className={className}>
      <p className="font-semibold">Important points</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted"><li>Thermodynamics</li><li>Formulas</li><li>Key diagrams</li></ul>
      <span className="mt-2 inline-block rounded-full bg-sky px-2 py-0.5">#Physics</span>
    </Mini>
  );
}

export function SyllabusMock({ className }: { className?: string }) {
  return (
    <Mini title="Syllabus" className={className}>
      {[["Computer Science", 72, "var(--accent)"], ["Data Structures", 55, "#BFD8FF"], ["Algorithms", 38, "#FFD66B"], ["Databases", 20, "#FFB4A8"]].map(([n, v, c]) => (
        <div key={n as string} className="mb-1.5 last:mb-0">
          <div className="flex justify-between"><span>{n}</span><span className="text-muted">{v}%</span></div>
          <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-panel"><div className="h-full rounded-full" style={{ width: `${v}%`, background: c as string }} /></div>
        </div>
      ))}
    </Mini>
  );
}

export function ThemesMock({ className }: { className?: string }) {
  return (
    <Mini title="Themes" className={className}>
      <div className="grid grid-cols-4 gap-1.5 text-center">
        {[["Sunny", "#FFD66B", "#1e1e1e"], ["Paper", "#F5ECD9", "#302d27"], ["Minimal", "#EEF3FE", "#17191c"], ["Dark", "#17191c", "#ecebe7"]].map(([n, bg, fg]) => (
          <div key={n}>
            <div className="grid h-9 place-items-center rounded-lg border border-line" style={{ background: bg, color: fg }}><span className="font-bold">Aa</span></div>
            <span className="text-muted">{n}</span>
          </div>
        ))}
      </div>
    </Mini>
  );
}
