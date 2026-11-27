import { ArrowLeft, Printer } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { FullPageSpinner } from "../components/ui/Spinner";
import { usePlanner, usePlannerTasks, useRoutine } from "../features/planner/hooks";
import { pct, typeMeta } from "../features/planner/meta";
import { splitRules } from "../features/planner/RoadmapView";
import { addDays, daysBetween, fmt, fmtTime } from "../lib/dates";
import type { DayType, TaskDetail } from "../lib/types";

const box = (done: boolean) => (done ? "☑" : "☐");
const DAY_TYPES: [DayType, string][] = [["weekday", "Monday to Friday"], ["saturday", "Saturday"], ["sunday", "Sunday"]];

/** A printable "field notes" copy of a planner: Print / Save as PDF from the browser. */
export function PlannerPrintPage() {
  const { id = "" } = useParams();
  const { data: planner, isLoading } = usePlanner(id);
  const { data: tasks = [] } = usePlannerTasks(id);
  const { data: routine = [] } = useRoutine();

  if (isLoading) return <FullPageSpinner />;
  if (!planner) return <p className="p-8">This planner doesn't exist.</p>;

  const totalWeeks = Math.floor(daysBetween(planner.start_date, planner.end_date) / 7) + 1;
  const done = tasks.filter((t) => t.status === "completed").length;
  const items = tasks.length + planner.topics_total;
  const itemsDone = done + planner.topics_done;
  const rules = splitRules(planner.study_rules);
  const byWeek = new Map<number, TaskDetail[]>();
  tasks.forEach((t) => {
    const n = Math.floor(daysBetween(planner.start_date, t.scheduled_date) / 7) + 1;
    byWeek.set(n, [...(byWeek.get(n) ?? []), t]);
  });

  return (
    // Always the Paper Journal look, whatever theme the student uses in the app.
    <div data-theme="paper" className="min-h-dvh bg-backdrop text-ink print:bg-white">
      <article className="print-sheet mx-auto max-w-4xl bg-surface p-6 font-[Patrick_Hand,cursive] text-[17px] leading-snug shadow-lg sm:p-10 print:max-w-none print:p-0 print:shadow-none">
        <div className="no-print mb-6 flex flex-wrap gap-2">
          <Link to={`/planner/${planner.id}?tab=roadmap`}><Button variant="outline" size="sm"><ArrowLeft size={14} /> Back</Button></Link>
          <Button size="sm" onClick={() => window.print()}><Printer size={14} /> Print / Save as PDF</Button>
          <p className="w-full text-sm text-muted">Tip: in the print dialog choose “Save as PDF” to keep a copy.</p>
        </div>

        <header className="border-b-2 border-dashed border-hairline pb-5">
          <p className="flex flex-wrap justify-between gap-2 text-sm uppercase tracking-wide text-muted">
            <span>StudyMate · {typeMeta(planner.planner_type).label} planner</span>
            <span>Printed {fmt(new Date().toISOString().slice(0, 10), { day: "numeric", month: "short", year: "numeric" })}</span>
          </p>
          <h1 className="mt-3 font-display text-4xl leading-none sm:text-5xl">{planner.title}</h1>
          {planner.description && <p className="mt-2 text-lg text-muted">{planner.description}</p>}
          <p className="mt-2">
            {fmt(planner.start_date, { day: "numeric", month: "short", year: "numeric" })} – {fmt(planner.end_date, { day: "numeric", month: "short", year: "numeric" })}
            {planner.exam_date && <> · Exam {fmt(planner.exam_date, { day: "numeric", month: "short", year: "numeric" })}</>}
            {planner.weekly_hours_target && <> · Target {planner.weekly_hours_target} h/week</>}
          </p>
        </header>

        <section className="my-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[[`${done}`, "Tasks completed"], [`${tasks.length}`, "Tasks in planner"], [`${pct(itemsDone, items)}%`, "Overall progress"], [`${totalWeeks}`, "Weeks in this plan"]].map(([v, l]) => (
            <div key={l} className="rounded-lg border border-dashed border-hairline p-3">
              <p className="text-3xl">{v}</p>
              <p className="text-sm text-muted">{l}</p>
            </div>
          ))}
        </section>

        {rules.length > 0 && (
          <section className="avoid-break mb-6">
            <h2 className="font-display text-2xl">✎ Study rules</h2>
            <ul className="mt-2 list-disc pl-6">{rules.map((r, i) => <li key={i}>{r}</li>)}</ul>
          </section>
        )}

        {routine.length > 0 && (
          <section className="avoid-break mb-6">
            <h2 className="font-display text-2xl">✎ Daily routine</h2>
            {DAY_TYPES.map(([type, label]) => {
              const blocks = routine.filter((b) => b.day_type === type);
              if (!blocks.length) return null;
              return (
                <div key={type} className="mt-2">
                  <h3 className="text-lg font-bold">{label}</h3>
                  <table className="w-full border-collapse text-left">
                    <tbody>
                      {blocks.map((b) => (
                        <tr key={b.id} className="border-b border-hairline align-top">
                          <td className="w-40 py-1.5 pr-3 text-muted">{b.start_time ? `${fmtTime(b.start_time)}${b.end_time ? `–${fmtTime(b.end_time)}` : ""}` : "—"}</td>
                          <td className="py-1.5 pr-3">{b.title}</td>
                          <td className="py-1.5 text-muted">{b.details}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </section>
        )}

        <section className="mb-6">
          <h2 className="font-display text-2xl">✎ Syllabus checklist</h2>
          <div className="mt-2 grid gap-4 sm:grid-cols-2 print:grid-cols-2">
            {planner.subjects.map((s) => (
              <div key={s.id} className="avoid-break border-l-4 pl-3" style={{ borderColor: s.color }}>
                <h3 className="text-lg font-bold">{s.name} <span className="text-sm font-normal text-muted">{s.topics.filter((t) => t.status === "completed").length}/{s.topics.length}</span></h3>
                <ul>{s.topics.map((t) => <li key={t.id}>{box(t.status === "completed")} {t.title}</li>)}</ul>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="font-display text-2xl">✎ {totalWeeks}-week roadmap</h2>
          {Array.from({ length: totalWeeks }, (_, i) => i + 1).map((n) => {
            const week = planner.weeks.find((w) => w.week_number === n);
            const list = byWeek.get(n) ?? [];
            if (!list.length && !week) return null;
            const start = addDays(planner.start_date, (n - 1) * 7);
            return (
              <div key={n} className="avoid-break mt-3 rounded-lg border border-hairline p-3">
                <h3 className="text-lg font-bold">Week {n}{week?.title ? ` · ${week.title}` : ""} <span className="text-sm font-normal text-muted">({fmt(start)} – {fmt(addDays(start, 6))})</span></h3>
                {week?.goal && <p className="text-muted">{week.goal}</p>}
                <ul className="mt-1">
                  {list.map((t) => (
                    <li key={t.id}>{box(t.status === "completed")} <b>{fmt(t.scheduled_date, { weekday: "short" })}</b>{t.subject ? ` · ${t.subject}` : ""} — {t.title}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>

        <footer className="mt-8 flex flex-wrap justify-between gap-2 border-t-2 border-dashed border-hairline pt-3 text-sm text-muted">
          <span>Made for steady progress, not perfection.</span>
          <span>One topic at a time · Keep showing up ✎</span>
        </footer>
      </article>
    </div>
  );
}
