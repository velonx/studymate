import clsx from "clsx";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { addDays, fmt, fmtMinutes, fmtTime, weekStart } from "../../lib/dates";
import type { DraftTask, Proposal } from "./api";

const ISSUE_STYLE = {
  error: { icon: CircleAlert, className: "bg-rose", label: "Must fix" },
  warning: { icon: TriangleAlert, className: "bg-sun/60", label: "Check" },
  info: { icon: Info, className: "bg-sky", label: "Note" },
} as const;

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="sm-card bg-surface px-4 py-3">
      <p className="font-display text-xl font-bold leading-tight">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

export function PlanPreview({ proposal }: { proposal: Proposal }) {
  const { tasks, issues, summary } = proposal.result;
  const subjects = proposal.request.subjects;

  const weeks = new Map<string, Map<string, DraftTask[]>>();
  for (const t of tasks) {
    const wk = weekStart(t.scheduled_date);
    if (!weeks.has(wk)) weeks.set(wk, new Map());
    const days = weeks.get(wk)!;
    days.set(t.scheduled_date, [...(days.get(t.scheduled_date) ?? []), t]);
  }
  const weekKeys = [...weeks.keys()];
  const [open, setOpen] = useState<Set<string>>(() => new Set(weekKeys.slice(0, 2)));
  const toggle = (wk: string) => setOpen((s) => { const n = new Set(s); if (n.has(wk)) n.delete(wk); else n.add(wk); return n; });

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat value={fmtMinutes(summary.total_minutes)} label={`planned over ${summary.study_days} study days`} />
        <Stat value={`${summary.topics_scheduled}/${summary.topics_total}`} label="topics scheduled" />
        <Stat value={String(summary.revision_days)} label={summary.revision_days === 1 ? "revision day before the exam" : "revision days before the exam"} />
        <Stat value={summary.last_day ? fmt(summary.last_day) : "—"} label="last study day" />
      </div>

      {issues.length > 0 ? (
        <ul className="space-y-2" aria-label="Plan checks">
          {issues.map((i, n) => {
            const s = ISSUE_STYLE[i.level];
            return (
              <li key={n} className={clsx("flex items-start gap-2.5 rounded-xl border-[1.5px] border-line px-3 py-2 text-sm", s.className)}>
                <s.icon size={17} className="mt-0.5 shrink-0" aria-hidden />
                <span><span className="font-semibold">{s.label}:</span> {i.message}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="flex items-center gap-2 rounded-xl border-[1.5px] border-line bg-[#d9f5e6] px-3 py-2 text-sm text-[#1e1e1e]">
          <CircleCheck size={17} /> All checks passed: every session fits your daily time and study days.
        </p>
      )}

      <div className="space-y-3">
        {weekKeys.map((wk, wi) => {
          const days = weeks.get(wk)!;
          const minutes = [...days.values()].flat().reduce((s, t) => s + t.duration_minutes, 0);
          const isOpen = open.has(wk);
          return (
            <section key={wk} className="sm-card overflow-clip bg-surface">
              <button type="button" onClick={() => toggle(wk)} aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-panel">
                <span className="font-display font-bold">Week {wi + 1} <span className="font-sans text-sm font-normal text-muted">· {fmt(wk)} – {fmt(addDays(wk, 6))}</span></span>
                <span className="text-xs text-muted">{days.size} days · {fmtMinutes(minutes)} {isOpen ? "▴" : "▾"}</span>
              </button>
              {isOpen && (
                <ul className="divide-y divide-hairline border-t-[1.5px] border-hairline">
                  {[...days.entries()].map(([day, list]) => (
                    <li key={day} className="grid gap-2 px-4 py-2.5 sm:grid-cols-[8.5rem_1fr]">
                      <p className="text-sm font-semibold">{fmt(day, { weekday: "short", day: "numeric", month: "short" })}</p>
                      <ul className="space-y-1.5">
                        {list.map((t, n) => {
                          const subject = t.subject_index !== null ? subjects[t.subject_index] : null;
                          return (
                            <li key={n} className="flex items-center gap-2 text-sm">
                              <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-line" style={{ background: subject?.color ?? "var(--accent)" }} />
                              <span className="w-16 shrink-0 text-xs text-muted">{fmtTime(t.start_time) ?? "—"}</span>
                              <span className={clsx("min-w-0 flex-1 [overflow-wrap:anywhere]", t.kind !== "study" && "font-semibold")}>{t.title}</span>
                              <span className="shrink-0 text-xs text-muted">{fmtMinutes(t.duration_minutes)}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
