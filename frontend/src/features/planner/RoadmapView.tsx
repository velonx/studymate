import clsx from "clsx";
import { Check, ChevronDown, Pencil } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { FormError } from "../../components/ui/Dialog";
import { inputClass } from "../../components/ui/Field";
import { ProgressBar } from "../../components/ui/Progress";
import { addDays, daysBetween, fmt, fmtMinutes, todayISO } from "../../lib/dates";
import type { PlannerDetail, TaskDetail } from "../../lib/types";
import { usePlannerTasks, useSaveWeek, useUpdatePlanner } from "./hooks";
import { pct } from "./meta";
import { useCompleteTask } from "./useCompleteTask";

export function splitRules(text: string): string[] {
  return text.split("\n").map((r) => r.replace(/^[\s\-•*]+/, "").trim()).filter(Boolean);
}

function StudyRules({ planner }: { planner: PlannerDetail }) {
  const update = useUpdatePlanner(planner.id);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(planner.study_rules);
  const [hours, setHours] = useState(planner.weekly_hours_target ?? "");
  const rules = splitRules(planner.study_rules);

  const save = (e: FormEvent) => {
    e.preventDefault();
    update.mutate({ study_rules: text, weekly_hours_target: hours === "" ? null : Number(hours) }, { onSuccess: () => setEditing(false) });
  };

  return (
    <section className="sm-card bg-cream p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold">✎ Your study rules</h3>
          <p className="text-xs text-ink/70">
            {planner.weekly_hours_target ? `Target: ${planner.weekly_hours_target} study hours a week` : "Set a weekly study-hour target to track against."}
          </p>
        </div>
        {!editing && (
          <Button size="sm" variant="outline" onClick={() => { setText(planner.study_rules); setHours(planner.weekly_hours_target ?? ""); update.reset(); setEditing(true); }}>
            <Pencil size={14} /> Edit
          </Button>
        )}
      </div>
      {editing ? (
        <form onSubmit={save} className="mt-3 space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="rules" className="block text-sm font-semibold">One rule per line</label>
            <textarea id="rules" rows={6} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)}
              placeholder={"e.g. Morning: 30 minutes recalling yesterday's topics\nSunday: timed practice and plan next week"}
              className={clsx(inputClass, "h-auto py-2.5 leading-relaxed")} />
          </div>
          <div className="max-w-56 space-y-1.5">
            <label htmlFor="hours-target" className="block text-sm font-semibold">Weekly study-hour target</label>
            <input id="hours-target" type="number" min={1} max={100} value={hours} onChange={(e) => setHours(e.target.value === "" ? "" : Number(e.target.value))} className={inputClass} />
          </div>
          <FormError error={update.error} />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={update.isPending}>{update.isPending ? "Saving…" : "Save rules"}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </form>
      ) : rules.length ? (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-relaxed">{rules.map((r, i) => <li key={i}>{r}</li>)}</ul>
      ) : (
        <p className="mt-3 text-sm text-muted">Write down the habits that keep you on track: when you study, how you revise, what you protect (sleep!).</p>
      )}
    </section>
  );
}

function WeekCard({ planner, number, start, tasks, open, onToggle }: {
  planner: PlannerDetail;
  number: number;
  start: string;
  tasks: TaskDetail[];
  open: boolean;
  onToggle: () => void;
}) {
  const week = planner.weeks.find((w) => w.week_number === number);
  const save = useSaveWeek(planner.id);
  const complete = useCompleteTask();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(week?.title ?? "");
  const [goal, setGoal] = useState(week?.goal ?? "");
  const today = todayISO();
  const end = addDays(start, 6);
  const done = tasks.filter((t) => t.status === "completed").length;
  const isCurrent = today >= start && today <= end;

  const byDay = new Map<string, TaskDetail[]>();
  tasks.forEach((t) => byDay.set(t.scheduled_date, [...(byDay.get(t.scheduled_date) ?? []), t]));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({ week_number: number, title, goal }, { onSuccess: () => setEditing(false) });
  };

  return (
    <section className={clsx("sm-card overflow-clip", isCurrent ? "bg-cream" : "bg-surface")}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-panel/60">
        <div className="min-w-0 flex-1">
          <p className="font-display font-bold">
            Week {number}{week?.title ? ` · ${week.title}` : ""}
            {isCurrent && <span className="ml-2 rounded-full border border-line bg-sun px-2 py-0.5 align-middle font-sans text-[11px] font-semibold">This week</span>}
          </p>
          <p className="text-xs text-muted">{fmt(start)} – {fmt(end)}{week?.goal ? ` · ${week.goal}` : ""}</p>
          {tasks.length > 0 && <div className="mt-2 max-w-72"><ProgressBar value={pct(done, tasks.length)} label={`Week ${number} progress`} /></div>}
        </div>
        <span className="shrink-0 text-xs font-semibold text-muted">{done}/{tasks.length}</span>
        <ChevronDown size={18} className={clsx("shrink-0 transition", open && "rotate-180")} />
      </button>

      {open && (
        <div className="space-y-3 border-t-[1.5px] border-hairline p-4">
          {editing ? (
            <form onSubmit={submit} className="grid gap-2 sm:grid-cols-[14rem_1fr_auto]">
              <input aria-label="Week title" maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Week title, e.g. OOP deep dive" className={inputClass} />
              <input aria-label="Week goal" maxLength={2000} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="What should this week achieve?" className={inputClass} />
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={save.isPending}>Save</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
              </div>
            </form>
          ) : (
            <button type="button" onClick={() => { setTitle(week?.title ?? ""); setGoal(week?.goal ?? ""); setEditing(true); }}
              className="flex min-h-9 items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
              <Pencil size={13} /> {week?.title || week?.goal ? "Edit week title & goal" : "Add a title & goal for this week"}
            </button>
          )}
          {tasks.length === 0 ? (
            <p className="text-sm text-muted">No tasks this week. Add some from the Schedule tab.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {[...byDay.entries()].map(([day, list]) => (
                <div key={day} className={clsx("rounded-xl border-[1.5px] border-dashed p-3", day === today ? "border-line bg-surface" : "border-hairline")}>
                  <h4 className="mb-1.5 text-sm font-bold">{fmt(day, { weekday: "long", day: "numeric", month: "short" })}</h4>
                  <ul className="space-y-1">
                    {list.map((t) => {
                      const isDone = t.status === "completed";
                      return (
                        <li key={t.id} className="flex items-start gap-2.5 border-b border-dotted border-hairline py-1.5 last:border-0">
                          <button type="button" onClick={() => complete.mutate({ id: t.id, completed: !isDone })} aria-pressed={isDone}
                            aria-label={`${isDone ? "Completed" : "Mark complete"}: ${t.title}`} className="group -m-2 grid h-10 w-10 shrink-0 place-items-center">
                            <span className={clsx("grid h-5 w-5 place-items-center rounded-md border-[1.5px] border-line", isDone ? "bg-accent text-on-accent" : "bg-surface group-hover:bg-sun")}>
                              {isDone && <Check size={12} strokeWidth={3} />}
                            </span>
                          </button>
                          <div className="min-w-0 flex-1">
                            <p className={clsx("text-sm leading-snug [overflow-wrap:anywhere]", isDone && "text-muted line-through")}>{t.title}</p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
                              {t.subject && <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full border border-line" style={{ background: t.subject_color ?? undefined }} />{t.subject}</span>}
                              <span>{fmtMinutes(t.duration_minutes)}</span>
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** The whole plan, week by week: the HTML planner's "12-week roadmap", backed by real tasks. */
export function RoadmapView({ planner }: { planner: PlannerDetail }) {
  const { data: tasks = [], isLoading } = usePlannerTasks(planner.id);
  const totalWeeks = Math.floor(daysBetween(planner.start_date, planner.end_date) / 7) + 1;
  const today = todayISO();
  const currentWeek = today < planner.start_date ? 1 : Math.min(totalWeeks, Math.floor(daysBetween(planner.start_date, today) / 7) + 1);
  const [open, setOpen] = useState<Set<number>>(() => new Set([currentWeek]));

  const byWeek = useMemo(() => {
    const m = new Map<number, TaskDetail[]>();
    for (const t of tasks) {
      const n = Math.floor(daysBetween(planner.start_date, t.scheduled_date) / 7) + 1;
      m.set(n, [...(m.get(n) ?? []), t]);
    }
    return m;
  }, [tasks, planner.start_date]);

  const toggle = (n: number) => setOpen((s) => { const next = new Set(s); if (next.has(n)) next.delete(n); else next.add(n); return next; });
  const weeks = Array.from({ length: totalWeeks }, (_, i) => i + 1);

  return (
    <div className="space-y-5">
      <StudyRules planner={planner} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">{totalWeeks}-week roadmap · tick each task as you finish it.</p>
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => setOpen(new Set(weeks))}>Expand all</Button>
          <Button size="sm" variant="ghost" onClick={() => setOpen(new Set())}>Collapse all</Button>
        </div>
      </div>
      {isLoading ? (
        <div className="h-40 animate-pulse rounded-[1.25rem] bg-panel" />
      ) : (
        <div className="space-y-3">
          {weeks.map((n) => (
            <WeekCard key={n} planner={planner} number={n} start={addDays(planner.start_date, (n - 1) * 7)} tasks={byWeek.get(n) ?? []} open={open.has(n)} onToggle={() => toggle(n)} />
          ))}
        </div>
      )}
    </div>
  );
}
