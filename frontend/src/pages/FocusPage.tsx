import clsx from "clsx";
import { Pause, Play, Square, Timer, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { ConfirmDialog, FormError, Segmented } from "../components/ui/Dialog";
import { Field, inputClass } from "../components/ui/Field";
import { Mascot } from "../components/ui/Mascot";
import { type FinishResult, type FocusSession, useActiveFocus, useFocusActions, useFocusSummary, useLastFinish, useRecentFocus } from "../features/focus/api";
import { fmtClock, fmtDuration, unlockAudio, useFocusClock, useWakeLock } from "../features/focus/clock";
import type { Links } from "../features/learning/api";
import { LinkPicker } from "../features/learning/LinkPicker";
import { useTasks } from "../features/planner/hooks";
import { fmt, fromISO, todayISO } from "../lib/dates";

type Preset = "25" | "45" | "60" | "custom" | "stopwatch";
const PRESETS: { value: Preset; label: string }[] = [
  { value: "25", label: "25 min" },
  { value: "45", label: "45 min" },
  { value: "60", label: "60 min" },
  { value: "custom", label: "Custom" },
  { value: "stopwatch", label: "Stopwatch" },
];

function TimerRing({ fraction, size = 260, children }: { fraction: number; size?: number; children: React.ReactNode }) {
  const r = (size - 26) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size, maxWidth: "100%" }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--tint-peach)" strokeWidth={18} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent)" strokeWidth={18} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(Math.max(fraction, 0), 1))} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: "stroke-dashoffset .3s linear" }} />
        <circle cx={size / 2} cy={size / 2} r={r - 11} fill="none" stroke="var(--line)" strokeWidth={1.5} />
        <circle cx={size / 2} cy={size / 2} r={r + 11} fill="none" stroke="var(--line)" strokeWidth={1.5} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

function Running({ s }: { s: FocusSession }) {
  const seconds = useFocusClock(s);
  const { pause, resume, finish, discard } = useFocusActions();
  const [markDone, setMarkDone] = useState(true);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [wake, setWake] = useState(true);
  useWakeLock(wake && s.status === "running");

  const target = s.mode === "countdown" && s.planned_minutes ? s.planned_minutes * 60 : null;
  const left = target === null ? null : target - seconds;
  const over = left !== null && left < 0;
  const fraction = target ? Math.min(seconds / target, 1) : (seconds % 3600) / 3600; // a stopwatch's ring fills once an hour
  const paused = s.status === "paused";
  const busy = pause.isPending || resume.isPending || finish.isPending;
  const err = pause.error ?? resume.error ?? finish.error ?? discard.error;

  return (
    <section className="sm-card space-y-5 bg-cream p-6 text-center" aria-label="Focus session">
      <div className="min-h-10 space-y-1">
        <p className="font-display text-lg font-bold">{s.label ?? (target ? "Focus session" : "Study session")}</p>
        {(s.subject || s.topic) && <p className="text-sm text-muted">{[s.subject, s.topic].filter(Boolean).join(" · ")}</p>}
      </div>

      <TimerRing fraction={fraction}>
        <div>
          <p role="timer" aria-label={over ? "Over time" : target ? "Time left" : "Time studied"} className="font-display text-5xl font-bold tabular-nums sm:text-6xl">
            {over ? `+${fmtClock(-left!)}` : fmtClock(left !== null ? left : seconds)}
          </p>
          <p className="mt-1 text-sm text-muted">
            {paused ? "Paused" : over ? "Over your goal. Wrap up when ready." : target ? `of ${s.planned_minutes} min` : "studied so far"}
          </p>
        </div>
      </TimerRing>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {paused ? (
          <Button type="button" onClick={() => resume.mutate(s.id)} disabled={busy}><Play size={16} /> Resume</Button>
        ) : (
          <Button type="button" onClick={() => pause.mutate(s.id)} disabled={busy}><Pause size={16} /> Pause</Button>
        )}
        <Button type="button" variant="outline" disabled={busy} onClick={() => finish.mutate({ id: s.id, complete_task: !!s.task_id && markDone })}><Square size={16} /> Finish</Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={() => setConfirmDiscard(true)}><Trash2 size={16} /> Discard</Button>
      </div>

      <div className="space-y-2 text-left text-sm">
        {s.task_id && (
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={markDone} onChange={(e) => setMarkDone(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]" />
            <span>Mark “{s.task_title}” as done when I finish</span>
          </label>
        )}
        <label className="flex items-start gap-3">
          <input type="checkbox" checked={wake} onChange={(e) => setWake(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]" />
          <span>Keep my screen on while the timer runs</span>
        </label>
      </div>
      <p className="text-xs text-muted">Only time with the timer running is recorded. Paused time isn't counted.</p>
      <FormError error={err} />
      <ConfirmDialog open={confirmDiscard} onClose={() => setConfirmDiscard(false)} busy={discard.isPending} confirmLabel="Discard session"
        title="Discard this session?" body="The time you've spent on it won't be recorded."
        onConfirm={() => discard.mutate(s.id, { onSuccess: () => setConfirmDiscard(false) })} />
    </section>
  );
}

function Setup({ onStarted }: { onStarted: () => void }) {
  const { start } = useFocusActions();
  const [params] = useSearchParams();
  const today = todayISO();
  const { data: todays = [] } = useTasks(today, today);
  const pending = todays.filter((t) => t.status !== "completed");
  const [preset, setPreset] = useState<Preset>("25");
  const [custom, setCustom] = useState(50);
  const [taskId, setTaskId] = useState(params.get("task") ?? "");
  const [links, setLinks] = useState<Links>({ planner_id: null, subject_id: null, topic_id: null });
  const [label, setLabel] = useState("");

  // A link from the dashboard names a task: use it only if it's still on today's list.
  useEffect(() => { if (taskId && todays.length && !pending.some((t) => t.id === taskId)) setTaskId(""); }, [todays.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const minutes = preset === "custom" ? custom : preset === "stopwatch" ? null : +preset;
  const valid = preset === "stopwatch" || (minutes !== null && minutes >= 1 && minutes <= 240);
  const go = () => {
    unlockAudio(); // a click is what lets the end-of-timer chime play later
    start.mutate({
      mode: preset === "stopwatch" ? "stopwatch" : "countdown",
      planned_minutes: minutes,
      ...(taskId ? { task_id: taskId } : links),
      label: label.trim() || null,
    }, { onSuccess: onStarted });
  };

  return (
    <section className="sm-card space-y-5 bg-surface p-6" aria-label="Start a focus session">
      <div className="flex items-center gap-3">
        <Mascot size={44} />
        <div>
          <h2 className="font-display text-lg font-bold">Start a focus session</h2>
          <p className="text-sm text-muted">Pick a length, start the timer, and StudyMate records how long you really studied.</p>
        </div>
      </div>
      <Segmented<Preset> label="How long?" value={preset} options={PRESETS} onChange={setPreset} />
      {preset === "custom" && (
        <Field label="Minutes" type="number" min={1} max={240} value={custom} onChange={(e) => setCustom(Math.round(+e.target.value))} className="max-w-[10rem]" hint="1 to 240" />
      )}
      {preset === "stopwatch" && <p className="text-sm text-muted">No countdown: the timer counts up until you finish.</p>}

      <div className="space-y-1.5">
        <label htmlFor="focus-task" className="block text-sm font-semibold">What are you studying?</label>
        <select id="focus-task" className={inputClass} value={taskId} onChange={(e) => setTaskId(e.target.value)}>
          <option value="">{pending.length ? "No specific task" : "No tasks left today"}</option>
          {pending.length > 0 && <optgroup label="Today's tasks">{pending.map((t) => <option key={t.id} value={t.id}>{t.title}{t.subject ? ` (${t.subject})` : ""}</option>)}</optgroup>}
        </select>
      </div>
      {!taskId && (
        <details className="group rounded-2xl border-[1.5px] border-hairline px-3.5 py-2.5" open={!!(links.planner_id || links.subject_id)}>
          <summary className="cursor-pointer text-sm font-semibold">Link it to a subject or topic <span className="font-normal text-muted">(optional)</span></summary>
          <div className="mt-3"><LinkPicker value={links} onChange={setLinks} /></div>
        </details>
      )}
      <Field label="Note (optional)" maxLength={200} value={label} placeholder={taskId ? "Defaults to the task name" : "e.g. Past paper, Q1–10"} onChange={(e) => setLabel(e.target.value)} />

      <FormError error={start.error} />
      <Button type="button" onClick={go} disabled={!valid || start.isPending} className="w-full sm:w-auto"><Timer size={16} /> {start.isPending ? "Starting…" : "Start focus"}</Button>
    </section>
  );
}

function Result({ r, onDone }: { r: FinishResult; onDone: () => void }) {
  const secs = r.session.base_seconds;
  return (
    <section className="sm-card space-y-3 bg-cream p-6 text-center" role="status" aria-live="polite">
      <Mascot size={64} className="mx-auto" />
      {r.saved ? (
        <>
          <p className="font-display text-2xl font-bold">You focused for {fmtDuration(secs)} 🎉</p>
          <p className="text-sm text-muted">
            {r.session.subject ? `${r.session.subject}${r.session.topic ? ` · ${r.session.topic}` : ""}. ` : ""}
            {r.task_completed ? `“${r.session.task_title}” is marked done. ` : ""}Saved to your study time.
          </p>
        </>
      ) : (
        <>
          <p className="font-display text-xl font-bold">That was under 30 seconds</p>
          <p className="text-sm text-muted">Sessions that short aren't saved. Start again when you're ready.</p>
        </>
      )}
      <Button type="button" onClick={onDone}>Start another</Button>
    </section>
  );
}

function Stats() {
  const [days, setDays] = useState<7 | 30>(7);
  const { data: sum } = useFocusSummary(days);
  const recent = useRecentFocus();
  const { remove } = useFocusActions();
  const [deleting, setDeleting] = useState<FocusSession | null>(null);
  const max = Math.max(1, ...(sum?.by_day.map((d) => d.seconds) ?? [1]));
  const subjectMax = Math.max(1, ...(sum?.by_subject.map((s) => s.seconds) ?? [1]));
  const tile = (label: string, value: string) => (
    <div className="rounded-2xl border-[1.5px] border-hairline bg-surface p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="font-display text-xl font-bold tabular-nums">{value}</p>
    </div>
  );

  return (
    <section className="space-y-4" aria-label="Your focus time">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold">Your focus time</h2>
        <div role="group" aria-label="Range" className="flex gap-1.5">
          {([7, 30] as const).map((d) => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}
              className={clsx("rounded-full border-[1.5px] border-line px-3 py-1 text-xs", days === d ? "bg-sun font-semibold" : "bg-surface hover:bg-panel")}>{d} days</button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tile("Today", fmtDuration(sum?.today_seconds ?? 0))}
        {tile(`Last ${days} days`, fmtDuration(sum?.range_seconds ?? 0))}
        {tile("Streak", `${sum?.streak_days ?? 0} day${sum?.streak_days === 1 ? "" : "s"}`)}
        {tile("Longest session", fmtDuration(sum?.longest_seconds ?? 0))}
      </div>

      <div className="sm-card bg-surface p-4">
        <div className="flex h-32 items-end gap-1" role="img" aria-label={`Focus time per day, last ${days} days`}>
          {sum?.by_day.map((d) => (
            <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${fmt(d.date)}: ${fmtDuration(d.seconds)}`}>
              <div className={clsx("w-full rounded-t-md border-[1.5px] border-line", d.date === sum.today ? "bg-accent" : "bg-peach", d.seconds === 0 && "border-dashed bg-transparent")}
                style={{ height: `${d.seconds ? Math.max(8, (d.seconds / max) * 100) : 4}%` }} />
              {days === 7 && <span className={clsx("text-[10px]", d.date === sum.today ? "font-bold" : "text-muted")}>{fromISO(d.date).toLocaleDateString(undefined, { weekday: "narrow" })}</span>}
            </div>
          ))}
        </div>
        {sum && sum.range_seconds === 0 && <p className="mt-3 text-center text-sm text-muted">No focus time yet. Your first session will show up here.</p>}
      </div>

      {!!sum?.by_subject.length && (
        <div className="sm-card space-y-2.5 bg-surface p-4">
          <h3 className="text-sm font-semibold">By subject</h3>
          {sum.by_subject.map((s) => (
            <div key={s.subject_id ?? "none"} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full border border-line" style={{ background: s.color ?? "var(--hairline)" }} /><span className="truncate">{s.name}</span></span>
                <span className="shrink-0 tabular-nums text-muted">{fmtDuration(s.seconds)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-panel"><div className="h-full rounded-full bg-accent" style={{ width: `${(s.seconds / subjectMax) * 100}%` }} /></div>
            </div>
          ))}
        </div>
      )}

      {!!recent.data?.length && (
        <div className="sm-card bg-surface p-4">
          <h3 className="mb-2 text-sm font-semibold">Recent sessions</h3>
          <ul className="divide-y divide-hairline">
            {recent.data.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{r.label ?? r.subject ?? "Study session"}</p>
                  <p className="truncate text-xs text-muted">{new Date(r.started_at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}{r.subject && r.label ? ` · ${r.subject}` : ""}</p>
                </div>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{fmtDuration(r.base_seconds)}</span>
                <button type="button" onClick={() => setDeleting(r)} aria-label={`Delete session ${r.label ?? ""}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted hover:bg-panel hover:text-ink"><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} busy={remove.isPending} title="Delete this session?"
        body={deleting && <>The {fmtDuration(deleting.base_seconds)} you recorded will be removed from your totals.</>}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })} />
    </section>
  );
}

export function FocusPage() {
  const { data: active, isLoading, error } = useActiveFocus();
  const { result, clear } = useLastFinish();

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-7">
      {isLoading ? (
        <div className="h-72 animate-pulse rounded-[1.25rem] bg-panel" />
      ) : error ? (
        <FormError error={error as Error} />
      ) : active ? (
        <Running s={active} />
      ) : result ? (
        <Result r={result} onDone={clear} />
      ) : (
        <Setup onStarted={clear} />
      )}
      <Stats />
    </div>
  );
}
