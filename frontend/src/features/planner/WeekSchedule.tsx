import clsx from "clsx";
import { Check, ChevronLeft, ChevronRight, Clock, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { addDays, fmt, fmtMinutes, fmtTime, todayISO, weekStart } from "../../lib/dates";
import type { PlannerSummary, TaskDetail } from "../../lib/types";
import { useTasks } from "./hooks";
import { useCompleteTask } from "./useCompleteTask";
import { TaskForm } from "./TaskForm";

type View = "week" | "day";
type Editing = { task?: TaskDetail; date: string } | null;

function TaskChip({ task, today, showPlanner, compact, onOpen }: {
  task: TaskDetail;
  today: string;
  showPlanner: boolean;
  compact: boolean;
  onOpen: () => void;
}) {
  const complete = useCompleteTask();
  const done = task.status === "completed";
  const missed = task.status === "pending" && task.scheduled_date < today;
  const time = fmtTime(task.start_time);

  return (
    <li
      className={clsx(
        "flex items-start gap-2 rounded-xl border-[1.5px] border-line p-2 shadow-[0_1.5px_0_var(--line)]",
        missed ? "bg-rose" : "bg-surface",
        compact ? "text-xs" : "text-sm",
      )}
      style={{ borderLeft: `5px solid ${task.subject_color ?? "var(--hairline)"}` }}
    >
      <button
        type="button"
        onClick={() => complete.mutate({ id: task.id, completed: !done })}
        aria-label={`${done ? "Completed" : "Mark complete"}: ${task.title}`}
        aria-pressed={done}
        // 40px tap target around a 20px box: the negative margin keeps the layout unchanged.
        className="group -m-2.5 grid h-10 w-10 shrink-0 place-items-center rounded-lg"
      >
        <span className={clsx(
          "grid h-5 w-5 place-items-center rounded-md border-[1.5px] border-line transition",
          done ? "bg-accent text-on-accent" : "bg-surface group-hover:bg-sun",
        )}>
          {done && <Check size={12} strokeWidth={3} />}
        </span>
      </button>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left" aria-label={`Edit ${task.title}`}>
        <span className={clsx("block font-semibold leading-snug [overflow-wrap:anywhere]", done && "text-muted line-through", compact && "line-clamp-2")}>{task.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
          {time && <span className="flex items-center gap-0.5"><Clock size={10} />{time}</span>}
          <span>{fmtMinutes(task.duration_minutes)}</span>
          {task.subject && !compact && <span>· {task.subject}</span>}
          {showPlanner && !compact && <span>· {task.planner_title}</span>}
          {missed && <span className="font-semibold text-ink">· missed</span>}
          {task.priority === "high" && <span className="font-semibold text-accent-strong">· high</span>}
        </span>
      </button>
    </li>
  );
}

export function WeekSchedule({ plannerId, planners, title }: { plannerId?: string; planners: PlannerSummary[]; title?: string }) {
  const today = todayISO();
  const [view, setView] = useState<View>("week");
  const [anchor, setAnchor] = useState(today);
  const [editing, setEditing] = useState<Editing>(null);

  const start = view === "week" ? weekStart(anchor) : anchor;
  const end = view === "week" ? addDays(start, 6) : anchor;
  const days = Array.from({ length: view === "week" ? 7 : 1 }, (_, i) => addDays(start, i));
  const { data: tasks, isLoading } = useTasks(start, end, plannerId);
  const writable = planners.filter((p) => p.status === "active" || p.status === "draft");

  const byDay = new Map(days.map((d) => [d, [] as TaskDetail[]]));
  tasks?.forEach((t) => byDay.get(t.scheduled_date)?.push(t));
  const totalMin = tasks?.reduce((s, t) => s + t.duration_minutes, 0) ?? 0;
  const doneCount = tasks?.filter((t) => t.status === "completed").length ?? 0;

  const step = view === "week" ? 7 : 1;
  const rangeLabel =
    view === "week" ? `${fmt(start)} – ${fmt(end, { day: "numeric", month: "short", year: "numeric" })}` : fmt(anchor, { weekday: "long", day: "numeric", month: "long" });

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {title && <h2 className="mr-2 font-display text-lg font-bold">{title}</h2>}
        <div className="flex items-center rounded-full border-[1.5px] border-line bg-surface">
          <button type="button" onClick={() => setAnchor(addDays(anchor, -step))} aria-label={`Previous ${view}`} className="grid h-9 w-9 place-items-center rounded-full hover:bg-panel"><ChevronLeft size={17} /></button>
          <button type="button" onClick={() => setAnchor(today)} className="h-9 rounded-full px-3 text-sm font-semibold hover:bg-panel">Today</button>
          <button type="button" onClick={() => setAnchor(addDays(anchor, step))} aria-label={`Next ${view}`} className="grid h-9 w-9 place-items-center rounded-full hover:bg-panel"><ChevronRight size={17} /></button>
        </div>
        <p className="text-sm font-semibold" aria-live="polite">{rangeLabel}</p>
        <div className="ml-auto flex items-center gap-2">
          <div role="group" aria-label="View" className="flex rounded-full border-[1.5px] border-line bg-surface p-0.5">
            {(["day", "week"] as View[]).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                className={clsx("h-8 rounded-full px-3.5 text-sm capitalize", view === v ? "bg-sun font-semibold" : "hover:bg-panel")}>{v}</button>
            ))}
          </div>
          <Button size="sm" disabled={!writable.length} onClick={() => setEditing({ date: anchor < today && view === "week" ? start : anchor })}>
            <Plus size={15} /> Task
          </Button>
        </div>
      </div>

      <p className="text-xs text-muted">
        {isLoading ? "Loading…" : `${tasks?.length ?? 0} tasks · ${fmtMinutes(totalMin)} planned · ${doneCount} done`}
      </p>

      <div className={clsx("grid gap-3", view === "week" && "xl:grid-cols-7")}>
        {days.map((d) => {
          const list = byDay.get(d) ?? [];
          const isToday = d === today;
          const mins = list.reduce((s, t) => s + t.duration_minutes, 0);
          return (
            <div key={d} className={clsx("flex flex-col rounded-2xl border-[1.5px] p-2.5", isToday ? "border-line bg-cream" : "border-hairline bg-surface")}>
              <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
                <p className="text-sm">
                  <span className="font-semibold">{fmt(d, { weekday: "short" })}</span>{" "}
                  <span className={clsx("inline-grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs", isToday && "border-[1.5px] border-line bg-sun font-bold")}>{fmt(d, { day: "numeric" })}</span>
                </p>
                {mins > 0 && <span className="text-[11px] text-muted">{fmtMinutes(mins)}</span>}
              </div>
              <ul className="flex-1 space-y-2">
                {list.map((t) => (
                  <TaskChip key={t.id} task={t} today={today} showPlanner={!plannerId} compact={view === "week"} onOpen={() => setEditing({ task: t, date: d })} />
                ))}
                {!isLoading && list.length === 0 && view === "day" && <li className="py-6 text-center text-sm text-muted">Nothing planned for this day.</li>}
              </ul>
              {writable.length > 0 && (
                <button type="button" onClick={() => setEditing({ date: d })} aria-label={`Add task on ${fmt(d, { weekday: "long", day: "numeric", month: "long" })}`}
                  className="mt-2 flex h-8 items-center justify-center gap-1 rounded-xl text-xs font-semibold text-muted hover:bg-panel hover:text-ink">
                  <Plus size={13} /> Add
                </button>
              )}
            </div>
          );
        })}
      </div>

      <Dialog open={!!editing} onClose={() => setEditing(null)} title={editing?.task ? "Edit task" : "Schedule a task"}>
        {editing && (
          <TaskForm
            key={editing.task?.id ?? editing.date}
            task={editing.task}
            date={editing.date}
            plannerId={plannerId}
            planners={writable}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>
    </section>
  );
}
