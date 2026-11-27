import clsx from "clsx";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { FormError } from "../components/ui/Dialog";
import { inputClass } from "../components/ui/Field";
import { Mascot } from "../components/ui/Mascot";
import { ProgressBar } from "../components/ui/Progress";
import { usePastReviews, useReviewWeek, useSaveReview, type WeekReviewPage } from "../features/learning/api";
import { pct } from "../features/planner/meta";
import { usePlanners } from "../features/planner/hooks";
import { addDays, fmt, fmtMinutes, todayISO, weekStart } from "../lib/dates";

const MOODS = [
  { value: 1, label: "Rough", emoji: "😣" },
  { value: 2, label: "Hard", emoji: "😕" },
  { value: 3, label: "Okay", emoji: "😐" },
  { value: 4, label: "Good", emoji: "🙂" },
  { value: 5, label: "Great", emoji: "🤩" },
];

function ReviewForm({ page, plannerId }: { page: WeekReviewPage; plannerId: string }) {
  const r = page.review;
  const [weak, setWeak] = useState<string[]>(r?.weak_topics.map((t) => t.id) ?? []);
  const [wentWell, setWentWell] = useState(r?.went_well ?? "");
  const [next, setNext] = useState(r?.next_week_priorities ?? "");
  const [rating, setRating] = useState<number | null>(r?.rating ?? null);
  const [confusing, setConfusing] = useState(r?.confusing ?? "");
  const [hours, setHours] = useState(r?.actual_minutes != null ? String(r.actual_minutes / 60) : "");
  const [saved, setSaved] = useState(false);
  const save = useSaveReview();
  // Suggest the topics actually studied this week first.
  const studied = new Set(page.summary.studied_topics.map((t) => t.id));
  const topics = [...page.all_topics].sort((a, b) => Number(studied.has(b.id)) - Number(studied.has(a.id)));
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? topics : topics.filter((t) => studied.has(t.id) || weak.includes(t.id));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        planner_id: plannerId, week_start: page.summary.week_start, weak_topic_ids: weak, went_well: wentWell, next_week_priorities: next, rating,
        confusing, actual_minutes: hours === "" ? null : Math.round(Number(hours) * 60),
      },
      { onSuccess: () => setSaved(true) },
    );
  };

  return (
    <form onSubmit={submit} onChange={() => setSaved(false)} className="sm-card space-y-5 bg-surface p-5">
      <fieldset>
        <legend className="text-sm font-semibold">How did the week feel?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {MOODS.map((m) => (
            <button key={m.value} type="button" aria-pressed={rating === m.value} onClick={() => { setRating(rating === m.value ? null : m.value); setSaved(false); }}
              className={clsx("flex flex-col items-center rounded-2xl border-[1.5px] border-line px-3 py-1.5 text-xs", rating === m.value ? "bg-sun font-semibold" : "bg-surface hover:bg-panel")}>
              <span className="text-xl" aria-hidden>{m.emoji}</span>{m.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <label htmlFor="went-well" className="block text-sm font-semibold">What went well?</label>
        <textarea id="went-well" rows={3} maxLength={5000} value={wentWell} onChange={(e) => setWentWell(e.target.value)} className={clsx(inputClass, "h-auto py-2.5")} placeholder="Topics that clicked, habits that worked" />
      </div>

      <fieldset>
        <legend className="text-sm font-semibold">Which topics still feel weak?</legend>
        <p className="text-xs text-muted">They're saved with this review so next week's plan can focus on them.</p>
        {topics.length === 0 ? (
          <p className="mt-2 text-sm text-muted">This planner has no topics yet.</p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2">
            {visible.map((t) => (
              <button key={t.id} type="button" aria-pressed={weak.includes(t.id)} onClick={() => { setWeak((w) => (w.includes(t.id) ? w.filter((x) => x !== t.id) : [...w, t.id])); setSaved(false); }}
                className={clsx("flex items-center gap-1.5 rounded-full border-[1.5px] border-line px-3 py-1 text-xs", weak.includes(t.id) ? "bg-rose font-semibold" : "bg-surface hover:bg-panel")}>
                <span className="h-2 w-2 rounded-full border border-line" style={{ background: t.subject_color }} />{t.title}
              </button>
            ))}
            {!showAll && topics.length > visible.length && (
              <button type="button" onClick={() => setShowAll(true)} className="flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-muted hover:bg-panel hover:text-ink">
                <Plus size={12} /> {visible.length ? `All ${topics.length} topics` : `Choose from ${topics.length} topics`}
              </button>
            )}
          </div>
        )}
      </fieldset>

      <div className="space-y-1.5">
        <label htmlFor="confusing" className="block text-sm font-semibold">What is still confusing?</label>
        <textarea id="confusing" rows={3} maxLength={5000} value={confusing} onChange={(e) => setConfusing(e.target.value)} className={clsx(inputClass, "h-auto py-2.5")} placeholder="Concepts to revisit, questions to ask…" />
      </div>

      <div className="max-w-xs space-y-1.5">
        <label htmlFor="actual-hours" className="block text-sm font-semibold">Actual study hours this week</label>
        <input id="actual-hours" type="number" min={0} max={168} step={0.5} value={hours} onChange={(e) => setHours(e.target.value)} className={inputClass}
          placeholder={`${(page.summary.completed_minutes / 60).toFixed(1)} from completed tasks`} />
        <p className="text-xs text-muted">Include study that wasn't a planned task. Leave empty to use completed tasks.</p>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="next-week" className="block text-sm font-semibold">Priorities for next week</label>
        <textarea id="next-week" rows={3} maxLength={5000} value={next} onChange={(e) => setNext(e.target.value)} className={clsx(inputClass, "h-auto py-2.5")} placeholder="e.g. Finish Unit 3, redo the normalization mistakes" />
      </div>

      <FormError error={save.error} />
      <div className="flex items-center justify-end gap-3">
        {saved && <span className="text-sm text-muted" role="status">Saved ✓</span>}
        <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : r ? "Update review" : "Save review"}</Button>
      </div>
    </form>
  );
}

export function WeeklyReviewPage() {
  const { data: planners, isLoading } = usePlanners();
  const [params, setParams] = useSearchParams();
  const active = planners?.filter((p) => p.status === "active") ?? [];
  const plannerId = params.get("planner") ?? active[0]?.id;
  const thisWeek = weekStart(todayISO());
  const week = params.get("week") ?? thisWeek;
  const { data: page, isLoading: loadingWeek } = useReviewWeek(plannerId, week);
  const { data: past = [] } = usePastReviews(plannerId);
  const go = (patch: Record<string, string>) => setParams({ ...(plannerId ? { planner: plannerId } : {}), week, ...patch }, { replace: true });

  if (isLoading) return <div className="m-7 h-64 animate-pulse rounded-[1.25rem] bg-panel" />;
  if (!active.length) {
    return (
      <div className="px-4 py-10 sm:px-7">
        <div className="sm-card mx-auto max-w-lg bg-cream p-8 text-center">
          <Mascot size={72} className="mx-auto" />
          <h3 className="mt-4 font-display text-xl font-bold">Nothing to review yet</h3>
          <p className="mt-1 text-sm text-muted">Weekly reviews look back at a planner's week. Create or generate a planner first.</p>
          <Link to="/planner" className="mt-5 inline-block"><Button><Plus size={16} /> Go to planners</Button></Link>
        </div>
      </div>
    );
  }

  const s = page?.summary;
  return (
    <div className="space-y-5 px-4 py-6 sm:px-7">
      <div>
        <h2 className="font-display text-2xl font-bold lg:hidden">Weekly Review</h2>
        <p className="text-sm text-muted">Ten minutes each weekend: see what happened, note what's weak, and set next week's focus.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {active.length > 1 && (
          <select aria-label="Planner" value={plannerId} onChange={(e) => go({ planner: e.target.value })} className={clsx(inputClass, "w-auto")}>
            {active.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        )}
        <div className="flex items-center rounded-full border-[1.5px] border-line bg-surface">
          <button type="button" onClick={() => go({ week: addDays(week, -7) })} aria-label="Previous week" className="grid h-9 w-9 place-items-center rounded-full hover:bg-panel"><ChevronLeft size={17} /></button>
          <button type="button" onClick={() => go({ week: thisWeek })} className="h-9 rounded-full px-3 text-sm font-semibold hover:bg-panel">This week</button>
          <button type="button" onClick={() => go({ week: addDays(week, 7) })} disabled={week >= thisWeek} aria-label="Next week" className="grid h-9 w-9 place-items-center rounded-full hover:bg-panel disabled:opacity-30"><ChevronRight size={17} /></button>
        </div>
        {s && <p className="text-sm font-semibold" aria-live="polite">Week {s.week_number} · {fmt(s.week_start)} – {fmt(s.week_end, { day: "numeric", month: "short", year: "numeric" })}</p>}
      </div>

      {loadingWeek || !page || !s || !plannerId ? (
        <div className="h-64 animate-pulse rounded-[1.25rem] bg-panel" />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[1fr_20rem]">
          <ReviewForm key={`${plannerId}-${s.week_start}`} page={page} plannerId={plannerId} />

          <aside className="space-y-4">
            <section className="sm-card space-y-3 bg-cream p-4">
              <h3 className="font-display font-bold">This week in numbers</h3>
              <div>
                <div className="mb-1 flex justify-between text-xs"><span>Tasks done</span><span className="font-semibold">{s.tasks_completed}/{s.tasks_planned}</span></div>
                <ProgressBar value={pct(s.tasks_completed, s.tasks_planned)} label="Tasks done this week" />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs"><span>Time studied</span><span className="font-semibold">{fmtMinutes(s.completed_minutes)} of {fmtMinutes(s.planned_minutes)}</span></div>
                <ProgressBar value={pct(s.completed_minutes, s.planned_minutes)} label="Time studied this week" />
              </div>
              {s.studied_topics.length > 0 && (
                <p className="text-xs"><span className="font-semibold">Studied:</span> {s.studied_topics.map((t) => t.title).join(", ")}</p>
              )}
            </section>
            {(s.missed_tasks.length > 0 || s.open_mistakes > 0) && (
              <section className="sm-card space-y-2 bg-surface p-4 text-sm">
                <h3 className="font-display font-bold">Carry forward</h3>
                {s.missed_tasks.length > 0 && (
                  <div>
                    <p className="font-semibold">{s.missed_tasks.length} task{s.missed_tasks.length === 1 ? "" : "s"} not done</p>
                    <ul className="ml-4 list-disc text-xs text-muted">{s.missed_tasks.slice(0, 5).map((t, i) => <li key={i}>{t}</li>)}</ul>
                    <Link to="/calendar" className="text-xs font-semibold underline">Reschedule in the calendar</Link>
                  </div>
                )}
                {s.open_mistakes > 0 && (
                  <p><span className="font-semibold">{s.open_mistakes} open mistake{s.open_mistakes === 1 ? "" : "s"}</span> in this planner. <Link to="/mistakes" className="text-xs font-semibold underline">Review them</Link></p>
                )}
              </section>
            )}
            {past.length > 0 && (
              <section className="sm-card bg-surface p-4">
                <h3 className="font-display font-bold">Past reviews</h3>
                <ul className="mt-2 space-y-1">
                  {past.map((r) => (
                    <li key={r.id}>
                      <button type="button" onClick={() => go({ week: r.week_start })}
                        className={clsx("flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-left text-sm hover:bg-panel", r.week_start === s.week_start && "bg-nav-active font-semibold")}>
                        <span>Week of {fmt(r.week_start)}</span>
                        <span className="text-xs text-muted">{r.rating ? MOODS[r.rating - 1].emoji : ""} {r.tasks_completed}/{r.tasks_planned} tasks{r.actual_minutes != null ? ` · ${fmtMinutes(r.actual_minutes)}` : ""}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
