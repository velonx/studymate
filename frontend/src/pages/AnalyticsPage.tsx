import clsx from "clsx";
import { ArrowRight, Lightbulb } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { BarChart } from "../components/charts/BarChart";
import { ProgressBar } from "../components/ui/Progress";
import { useAnalyticsOverview, useSubjectAnalytics, type AnalyticsOverview } from "../features/learning/api";
import { pct } from "../features/planner/meta";
import { fmt, fmtMinutes, todayISO } from "../lib/dates";

const RANGES = [7, 30, 90];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const hoursTick = (m: number) => (m === 0 ? "0" : m % 60 === 0 ? `${m / 60}h` : `${(m / 60).toFixed(1)}h`);

function Tile({ label, value, sub, tint }: { label: string; value: ReactNode; sub?: string; tint: string }) {
  return (
    <div className={clsx("sm-card p-4", tint)}>
      <p className="text-xs text-ink/70">{label}</p>
      <p className="font-display text-2xl font-bold leading-tight">{value}</p>
      {sub && <p className="text-[11px] text-ink/60">{sub}</p>}
    </div>
  );
}

function Card({ title, sub, children, className }: { title: string; sub?: string; children: ReactNode; className?: string }) {
  return (
    <section className={clsx("sm-card bg-surface p-5", className)}>
      <h3 className="font-display font-bold">{title}</h3>
      {sub && <p className="text-xs text-muted">{sub}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function insights(o: AnalyticsOverview, days: number): { text: string; to?: string; cta?: string }[] {
  const out: { text: string; to?: string; cta?: string }[] = [];
  if (o.missed_tasks) out.push({ text: `${o.missed_tasks} task${o.missed_tasks === 1 ? " is" : "s are"} overdue from the last ${days} days. Move them to a free day or mark them done.`, to: "/calendar", cta: "Open calendar" });
  if (o.open_mistakes) out.push({ text: `${o.open_mistakes} mistake${o.open_mistakes === 1 ? "" : "s"} still to review. Re-attempting them is the fastest revision you can do.`, to: "/mistakes", cta: "Review mistakes" });
  const best = o.weekday_minutes.indexOf(Math.max(...o.weekday_minutes));
  if (o.total_minutes && best >= 0) out.push({ text: `${WEEKDAY_NAMES[best]} is your strongest study day. Put your hardest topics there.` });
  if (o.consistency < 50 && o.tasks_due) out.push({ text: `You studied on ${o.active_days} of ${days} days. Short daily sessions beat long irregular ones.` });
  if (!out.length) out.push({ text: "Complete a few tasks and your patterns will show up here." });
  return out;
}

export function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const { data: o, isLoading } = useAnalyticsOverview(days);
  const { data: subjects = [] } = useSubjectAnalytics();
  const today = todayISO();

  return (
    <div className="space-y-5 px-4 py-6 sm:px-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold lg:hidden">Analytics</h2>
          <p className="text-sm text-muted">Built from the tasks you actually completed{o ? `, ${fmt(o.start)} – ${fmt(o.end)}` : ""}.</p>
        </div>
        <div role="group" aria-label="Time range" className="flex rounded-full border-[1.5px] border-line bg-surface p-0.5">
          {RANGES.map((r) => (
            <button key={r} type="button" aria-pressed={days === r} onClick={() => setDays(r)}
              className={clsx("h-8 rounded-full px-3.5 text-sm", days === r ? "bg-sun font-semibold" : "hover:bg-panel")}>
              {r} days
            </button>
          ))}
        </div>
      </div>

      {isLoading || !o ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="sm-card h-24 animate-pulse bg-panel" />)}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Tile tint="bg-cream" label="Study time" value={fmtMinutes(o.total_minutes)} sub={`${o.tasks_completed} tasks completed`} />
            <Tile tint="bg-sky" label="Consistency" value={`${o.consistency}%`} sub={`studied on ${o.active_days} of ${days} days`} />
            <Tile tint="bg-sun" label="Tasks done on plan" value={`${o.completion_rate}%`} sub={`${o.missed_tasks} overdue of ${o.tasks_due} due`} />
            <Tile tint="bg-rose" label="Streak" value={`${o.streak_days} ${o.streak_days === 1 ? "day" : "days"}`} sub={`best ever: ${o.best_streak}`} />
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            <Card title="Study time per day" sub="Minutes from completed tasks, by the day you completed them" className="xl:col-span-2">
              <BarChart
                title={`Study time per day, last ${days} days`}
                formatTick={hoursTick}
                bars={o.days.map((d) => ({
                  key: d.date,
                  label: days <= 7 ? fmt(d.date, { weekday: "short" }) : fmt(d.date, { day: "numeric", month: days > 31 ? "short" : undefined }),
                  value: d.minutes,
                  valueText: d.minutes ? `${fmtMinutes(d.minutes)} · ${d.tasks} task${d.tasks === 1 ? "" : "s"}` : "No study",
                  detail: fmt(d.date, { weekday: "short", day: "numeric", month: "short" }),
                  highlight: d.date === today,
                }))}
              />
            </Card>
            <Card title="By day of the week" sub={`Total over the last ${days} days`}>
              <BarChart
                title="Study time by day of the week"
                formatTick={hoursTick}
                height={180}
                bars={o.weekday_minutes.map((m, i) => ({ key: WEEKDAYS[i], label: WEEKDAYS[i], value: m, valueText: fmtMinutes(m), detail: WEEKDAY_NAMES[i] }))}
              />
            </Card>
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            <Card title="Subjects" sub="Across your active planners" className="xl:col-span-2">
              {subjects.length === 0 ? (
                <p className="text-sm text-muted">Add subjects to a planner to see them here.</p>
              ) : (
                <div className="-mx-1 overflow-x-auto">
                  <table className="w-full min-w-[34rem] text-sm">
                    <thead>
                      <tr className="text-left text-xs text-muted">
                        <th scope="col" className="px-1 pb-2 font-semibold">Subject</th>
                        <th scope="col" className="w-36 px-1 pb-2 font-semibold">Syllabus</th>
                        <th scope="col" className="px-1 pb-2 text-right font-semibold">Studied</th>
                        <th scope="col" className="px-1 pb-2 text-right font-semibold">Tasks</th>
                        <th scope="col" className="px-1 pb-2 text-right font-semibold">Overdue</th>
                        <th scope="col" className="px-1 pb-2 text-right font-semibold">Mistakes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subjects.map((s) => (
                        <tr key={s.subject_id} className="border-t border-hairline">
                          <th scope="row" className="px-1 py-2.5 text-left font-semibold">
                            <span className="flex items-center gap-2">
                              <span className="h-3 w-3 shrink-0 rounded-full border border-line" style={{ background: s.color }} />
                              <span className="min-w-0">
                                <span className="block truncate">{s.name}</span>
                                <span className="block truncate text-[11px] font-normal text-muted">{s.planner}</span>
                              </span>
                            </span>
                          </th>
                          <td className="px-1 py-2.5">
                            <div className="flex items-center gap-2">
                              <div className="flex-1"><ProgressBar value={pct(s.topics_done, s.topics_total)} label={`${s.name} syllabus`} /></div>
                              <span className="w-9 text-right text-xs tabular-nums">{s.topics_done}/{s.topics_total}</span>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-1 py-2.5 text-right tabular-nums">{fmtMinutes(s.completed_minutes)}<span className="text-muted"> / {fmtMinutes(s.planned_minutes)}</span></td>
                          <td className="px-1 py-2.5 text-right tabular-nums">{s.tasks_done}/{s.tasks_total}</td>
                          <td className={clsx("px-1 py-2.5 text-right tabular-nums", s.tasks_missed ? "font-semibold" : "text-muted")}>{s.tasks_missed}</td>
                          <td className={clsx("px-1 py-2.5 text-right tabular-nums", s.open_mistakes ? "font-semibold" : "text-muted")}>{s.open_mistakes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
            <Card title="What to do next" sub={`Syllabus ${o.syllabus_completion}% complete · ${o.mastered_mistakes} mistakes mastered`}>
              <ul className="space-y-3">
                {insights(o, days).map((i) => (
                  <li key={i.text} className="flex gap-2.5 text-sm">
                    <Lightbulb size={16} className="mt-0.5 shrink-0" aria-hidden />
                    <span>
                      {i.text}{" "}
                      {i.to && <Link to={i.to} className="-my-2 inline-flex min-h-9 items-center gap-0.5 font-semibold underline">{i.cta} <ArrowRight size={12} /></Link>}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
