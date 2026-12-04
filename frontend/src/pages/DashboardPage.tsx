import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { ArrowRight, BookOpenCheck, CalendarClock, CalendarDays, Check, Clock, Flame, ListChecks, Play, Plus, type LucideIcon, Timer } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Mascot } from "../components/ui/Mascot";
import { ProgressBar, Ring } from "../components/ui/Progress";
import { useMe } from "../features/auth/useAuth";
import { useCompleteTask } from "../features/planner/useCompleteTask";
import { api } from "../lib/api";
import { fmt, fmtTime } from "../lib/dates";
import type { DashboardSummary } from "../lib/types";

const KEY = ["dashboard"];


function StatCard({ value, label, tint, icon: Icon, iconClass }: { value: ReactNode; label: string; tint: string; icon: LucideIcon; iconClass?: string }) {
  return (
    <div className={clsx("sm-card relative h-28 overflow-clip p-4", tint)}>
      <p className="font-display text-xl font-bold leading-tight sm:text-2xl">{value}</p>
      <p className="text-xs text-ink/70 sm:text-sm">{label}</p>
      <span className="absolute -bottom-3 -right-3 grid h-16 w-16 place-items-center rounded-full border-[1.5px] border-line bg-surface/70">
        <Icon size={30} strokeWidth={2.2} className={iconClass} />
      </span>
    </div>
  );
}

function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={clsx("sm-card relative overflow-clip bg-surface p-5", className)}>{children}</section>;
}

function Blob({ className }: { className: string }) {
  return <span aria-hidden className={clsx("pointer-events-none absolute rounded-full", className)} />;
}

function MonthlyActivity({ data }: { data: DashboardSummary }) {
  const today = new Date(data.today + "T00:00:00");
  const year = today.getFullYear();
  const month = today.getMonth();
  const lead = (new Date(year, month, 1).getDay() + 6) % 7; // Monday-first grid
  const days = new Date(year, month + 1, 0).getDate();
  const active = new Set(data.month_active_days);
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];

  return (
    <section className="sm-card relative overflow-clip bg-cream p-5">
      <Blob className="-left-10 -top-10 h-32 w-32 bg-sun/70" />
      <Blob className="-bottom-12 -right-12 h-36 w-36 bg-sun/70" />
      <div className="relative">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display font-bold">Monthly Activity <CalendarDays size={17} /></h2>
          <span className="text-sm font-medium text-ink/70">{today.toLocaleString(undefined, { month: "long" })}</span>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-y-2 text-center text-[11px]">
          {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="font-semibold text-ink/60">{d}</span>)}
          {cells.map((d, i) => (
            <span key={i} className="grid place-items-center">
              {d && (
                <span
                  className={clsx(
                    "grid h-7 w-7 place-items-center rounded-full text-[11px]",
                    d === today.getDate() ? "border-[1.5px] border-line bg-sun font-bold" : active.has(d) ? "border-[1.5px] border-line bg-accent font-semibold text-on-accent" : "text-ink/70",
                  )}
                >
                  {d}
                </span>
              )}
            </span>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink/70">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-accent" /> Studied</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border border-line bg-sun" /> Today</span>
          <span className="ml-auto font-semibold text-ink">Best streak: {data.best_streak} days 🔥</span>
        </div>
      </div>
    </section>
  );
}

function SubjectsCard({ data }: { data: DashboardSummary }) {
  return (
    <Panel className="flex-1">
      <Blob className="-right-8 -top-8 h-28 w-28 bg-cream" />
      <Mascot size={58} className="absolute right-3 top-3" />
      <h2 className="relative font-display font-bold">Syllabus by subject</h2>
      <p className="relative text-xs text-muted">Topics completed across your active planners</p>
      {data.subjects.length === 0 ? (
        <p className="mt-10 text-sm text-muted">Add subjects to a planner and your progress will appear here.</p>
      ) : (
        <ul className="relative mt-8 space-y-3">
          {data.subjects.map((s) => {
            const pct = s.total_topics ? Math.round((s.completed_topics * 100) / s.total_topics) : 0;
            return (
              <li key={s.name} className="rounded-2xl border-[1.5px] border-line px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-sm">
                  <span className="h-3 w-3 rounded-full border border-line" style={{ background: s.color }} />
                  <span className="truncate font-semibold">{s.name}</span>
                  <span className="ml-auto text-xs text-muted">{s.completed_topics}/{s.total_topics} topics</span>
                </div>
                <div className="mt-2 h-2 overflow-clip rounded-full bg-hairline">
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, background: s.color, boxShadow: "inset 0 0 0 1px var(--line)" }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function TodayTasks({ data }: { data: DashboardSummary }) {
  const toggle = useCompleteTask();
  return (
    <Panel>
      <Blob className="-right-8 -top-8 h-24 w-24 bg-cream" />
      <div className="relative flex items-center justify-between">
        <div>
          <h2 className="font-display font-bold">Today's Tasks</h2>
          <p className="text-xs text-muted">{data.today_completion}% complete</p>
        </div>
        <Link to="/calendar" aria-label="Open calendar" className="grid h-9 w-9 place-items-center rounded-full hover:bg-panel"><ArrowRight size={18} /></Link>
      </div>
      {data.today_tasks.length === 0 ? (
        <div className="relative mt-6 rounded-2xl border-[1.5px] border-dashed border-line p-5 text-center text-sm text-muted">
          Nothing scheduled today. Enjoy the break — or add a task to your planner.
        </div>
      ) : (
        <ul className="relative mt-4 space-y-2">
          {data.today_tasks.map((t) => {
            const done = t.status === "completed";
            return (
              <li key={t.id} className="flex items-center gap-2">
                <button onClick={() => toggle.mutate({ id: t.id, completed: !done })} aria-pressed={done} aria-label={`${done ? "Completed" : "Mark complete"}: ${t.title}`}
                  className={clsx("flex min-w-0 flex-1 items-center gap-3 rounded-2xl border-[1.5px] border-line px-3 py-2.5 text-left transition hover:bg-panel", done && "bg-panel")}>
                  <span className={clsx("grid h-6 w-6 shrink-0 place-items-center rounded-full border-[1.5px] border-line", done ? "bg-accent text-on-accent" : "bg-surface")}>
                    {done && <Check size={14} strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={clsx("block truncate text-sm font-semibold", done && "text-muted line-through")}>{t.title}</span>
                    <span className="flex items-center gap-1.5 text-[11px] text-muted">
                      {t.subject && <span className="h-2 w-2 rounded-full" style={{ background: t.subject_color ?? undefined }} />}
                      {t.subject} · {t.duration_minutes} min
                    </span>
                  </span>
                  {t.priority === "high" && !done && <span className="rounded-full border border-line bg-rose px-2 py-0.5 text-[10px] font-semibold">High</span>}
                </button>
                {!done && (
                  <Link to={`/focus?task=${t.id}`} aria-label={`Start a focus session for ${t.title}`} title="Start a focus session"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-[1.5px] border-line bg-surface hover:bg-sun"><Timer size={16} /></Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function WeeklyStudy({ data }: { data: DashboardSummary }) {
  const total = data.week_minutes.reduce((a, b) => a + b, 0);
  const pct = data.week_target_minutes ? Math.min(100, Math.round((total * 100) / data.week_target_minutes)) : 0;
  const max = Math.max(...data.week_minutes, 1);
  const todayIdx = (new Date(data.today + "T00:00:00").getDay() + 6) % 7;
  return (
    <Panel>
      <h2 className="font-display font-bold">Weekly Study</h2>
      <p className="text-xs text-muted">{(total / 60).toFixed(1)}h of {(data.week_target_minutes / 60).toFixed(0)}h target</p>
      <div className="mt-4 flex items-center gap-5">
        <Ring value={pct} size={118} label="Weekly target" />
        <div className="flex h-24 flex-1 items-end justify-between gap-1.5" aria-label="Minutes studied per day this week">
          {data.week_minutes.map((m, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1">
              <div className={clsx("w-full rounded-md border-[1.5px] border-line", i === todayIdx ? "bg-accent" : "bg-peach")} style={{ height: `${Math.max(6, (m / max) * 72)}px` }} title={`${m} min`} />
              <span className={clsx("text-[10px]", i === todayIdx ? "font-bold" : "text-muted")}>{"MTWTFSS"[i]}</span>
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}

function ContinueCard({ data }: { data: DashboardSummary }) {
  const p = data.continue_planner;
  if (!p) {
    return (
      <Panel className="flex flex-col items-center gap-3 py-10 text-center">
        <Blob className="-right-10 -top-10 h-32 w-32 bg-peach" />
        <Mascot size={64} />
        <h2 className="font-display text-xl font-bold">Create your first study planner</h2>
        <p className="max-w-sm text-sm text-muted">Add your subjects and syllabus, then schedule daily tasks. Your progress will show up right here.</p>
        <Link to="/planner/generate"><Button><Plus size={16} /> Generate a plan</Button></Link>
      </Panel>
    );
  }
  return (
    <Panel>
      <Blob className="-right-10 -top-10 h-32 w-32 bg-peach" />
      <div className="relative flex items-start justify-between">
        <div>
          <h2 className="font-display font-bold">Continue Studying</h2>
          <p className="text-xs text-muted">Pick up where you left off</p>
        </div>
        <Link to={`/planner/${p.id}`} aria-label="Open planner" className="grid h-9 w-9 place-items-center rounded-full hover:bg-surface/60"><ArrowRight size={18} /></Link>
      </div>
      <div className="relative mt-4 grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="flex min-h-36 flex-col justify-between rounded-2xl bg-peach p-4">
          <p className="font-display font-bold leading-snug">{p.title}</p>
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full border-[1.5px] border-line bg-accent text-on-accent shadow-[0_2px_0_var(--line)]">
            <Play size={20} fill="currentColor" />
          </span>
          <p className="text-xs font-medium">Week {Math.min(p.current_week, p.total_weeks)} of {p.total_weeks}</p>
        </div>
        <div className="space-y-5 md:border-l-2 md:border-dashed md:border-line md:pl-5">
          <div>
            <div className="mb-1.5 flex justify-between text-sm"><span className="font-semibold">This week</span><span><b>{p.week_progress}%</b> done</span></div>
            <ProgressBar value={p.week_progress} label="This week's progress" />
          </div>
          <div>
            <div className="mb-1.5 flex justify-between text-sm"><span className="font-semibold">Overall plan</span><span><b>{p.overall_progress}%</b> done</span></div>
            <ProgressBar value={p.overall_progress} label="Overall progress" />
          </div>
          {p.next_task && <p className="text-xs text-muted">Up next: <span className="font-semibold text-ink">{p.next_task}</span></p>}
          <div className="flex justify-end">
            <Link to={`/planner/${p.id}?tab=schedule`}><Button size="sm">Continue</Button></Link>
          </div>
        </div>
      </div>
    </Panel>
  );
}

function WeekFocus({ data }: { data: DashboardSummary }) {
  if (!data.week_focus?.some((d) => d.tasks_total)) return null;
  return (
    <Panel>
      <h2 className="font-display font-bold">This week's focus</h2>
      <p className="text-xs text-muted">Subjects on your plan each day</p>
      <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {data.week_focus.map((d) => {
          const isToday = d.date === data.today;
          return (
            <li key={d.date} className={clsx("rounded-xl border-[1.5px] p-2.5", isToday ? "border-line bg-cream" : "border-dashed border-hairline")}>
              <p className="text-sm font-bold">{fmt(d.date, { weekday: "short" })} <span className="font-normal text-muted">{fmt(d.date, { day: "numeric" })}</span></p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {d.subjects.length ? d.subjects.map((s) => (
                  <span key={s.name} className="flex max-w-full items-center gap-1 rounded-full bg-panel px-2 py-0.5 text-[11px]">
                    <span className="h-2 w-2 shrink-0 rounded-full border border-line" style={{ background: s.color }} />
                    <span className="truncate">{s.name}</span>
                  </span>
                )) : <span className="text-[11px] text-muted">{d.tasks_total ? "Review" : "Rest"}</span>}
              </div>
              {d.tasks_total > 0 && <p className="mt-1.5 text-[11px] text-muted">{d.tasks_done}/{d.tasks_total} done</p>}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

function TodayRoutine({ data }: { data: DashboardSummary }) {
  const now = new Date().toTimeString().slice(0, 8);
  return (
    <Panel>
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display font-bold">Today's routine <Clock size={16} /></h2>
        <Link to="/routine" className="-mx-2 -my-2 inline-flex min-h-9 items-center px-2 text-xs font-semibold underline">Edit</Link>
      </div>
      {!data.routine_today?.length ? (
        <p className="mt-2 text-sm text-muted">Plan study blocks around your day. <Link to="/routine" className="font-semibold underline">Set up a routine</Link></p>
      ) : (
        <ul className="mt-2">
          {data.routine_today.map((b, i) => {
            const current = !!b.start_time && !!b.end_time && b.start_time <= now && now < b.end_time;
            return (
              <li key={i} className={clsx("flex gap-3 rounded-lg px-2 py-1.5 text-sm", current && "bg-sun font-semibold")}>
                <span className="w-24 shrink-0 tabular-nums text-muted">{b.start_time ? fmtTime(b.start_time) : "·"}</span>
                <span className="min-w-0">{b.title}{current && <span className="ml-1 text-[11px]">· now</span>}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function StudyRulesCard({ data }: { data: DashboardSummary }) {
  if (!data.study_rules?.length || !data.continue_planner) return null;
  return (
    <section className="sm-card bg-cream p-5">
      <h2 className="font-display font-bold">✎ Your study rules</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{data.study_rules.slice(0, 6).map((r, i) => <li key={i}>{r}</li>)}</ul>
      <Link to={`/planner/${data.continue_planner.id}?tab=roadmap`} className="-mx-2 -my-2 mt-1 inline-flex min-h-9 items-center px-2 text-xs font-semibold underline">Edit rules</Link>
    </section>
  );
}

export function DashboardPage() {
  const { data: me } = useMe();
  const { data, isLoading, error } = useQuery({ queryKey: KEY, queryFn: () => api<DashboardSummary>("/dashboard/summary") });

  if (isLoading) return <div className="p-8 text-sm text-muted">Loading your dashboard…</div>;
  // Saved (offline) data beats an error: only show the error when there's nothing to show.
  if (!data) return <div className="p-8 text-sm" role="alert">Couldn't load your dashboard. {error?.message}</div>;

  const first = me?.profile.full_name.split(" ")[0];
  const doneToday = data.today_tasks.filter((t) => t.status === "completed").length;
  const bubble = data.streak_days > 0
    ? <>You're on fire! 🔥 Keep the <b>{data.streak_days}-day</b> streak going!</>
    : <>Complete one task today to start a new streak ✨</>;

  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-5 px-4 py-6 sm:px-7">
        <div className="flex flex-wrap items-center gap-4">
          <h2 className="font-display text-3xl font-extrabold sm:text-4xl">Hello {first}!</h2>
          <Mascot size={56} />
          <p className="relative rounded-2xl bg-cream px-4 py-2.5 text-sm before:absolute before:-left-2 before:top-1/2 before:h-4 before:w-4 before:-translate-y-1/2 before:rotate-45 before:bg-cream">
            {bubble}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatCard value={`${doneToday}/${data.today_tasks.length}`} label="Today's tasks" tint="bg-cream" icon={ListChecks} />
          <StatCard value={`${data.syllabus_completion}%`} label="Syllabus done" tint="bg-sky" icon={BookOpenCheck} />
          <StatCard value={`${data.streak_days} ${data.streak_days === 1 ? "Day" : "Days"}`} label="Streak" tint="bg-sun" icon={Flame} iconClass="fill-accent text-ink" />
          <StatCard
            value={data.exam ? `${data.exam.days_left} days` : "—"}
            label={data.exam ? "Until exam" : "No exam date"}
            tint="bg-rose"
            icon={CalendarClock}
          />
        </div>

        <ContinueCard data={data} />

        <WeekFocus data={data} />

        <div className="grid gap-5 xl:grid-cols-2">
          <TodayTasks data={data} />
          <WeeklyStudy data={data} />
        </div>
      </div>

      <aside className="flex flex-col gap-5 border-t-2 border-dashed border-line px-4 py-6 sm:px-7 lg:border-l-2 lg:border-t-0 lg:px-5">
        <TodayRoutine data={data} />
        <MonthlyActivity data={data} />
        <StudyRulesCard data={data} />
        <SubjectsCard data={data} />
      </aside>
    </div>
  );
}
