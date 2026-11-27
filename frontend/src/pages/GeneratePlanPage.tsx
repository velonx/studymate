import clsx from "clsx";
import { ArrowLeft, ArrowRight, Check, Plus, ShieldCheck, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { FormError, Segmented } from "../components/ui/Dialog";
import { Field } from "../components/ui/Field";
import { Mascot } from "../components/ui/Mascot";
import { useMe } from "../features/auth/useAuth";
import { useAIStatus, useApproveProposal, useCreateProposal, useDiscardProposal, type PlanRequest, type Proposal } from "../features/generator/api";
import { PlanPreview } from "../features/generator/PlanPreview";
import { newSubject, SubjectEditor, topicCount, type SubjectState } from "../features/generator/SubjectEditor";
import { PLANNER_TYPES } from "../features/planner/meta";
import { addDays, fmtMinutes, todayISO } from "../lib/dates";
import type { PlannerType } from "../lib/types";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const STEPS = ["Your goal", "Your time", "Subjects & syllabus", "Review & approve"];
const DRAFT_KEY = "sm-plan-draft";

type Form = Omit<PlanRequest, "subjects"> & { subjects: SubjectState[] };

function initialForm(prefs?: { daily_study_target: number; weekly_holidays: string[]; preferred_start_time: string | null }): Form {
  const today = todayISO();
  return {
    title: "",
    description: null,
    planner_type: "exam",
    start_date: today,
    end_date: addDays(today, 42),
    exam_date: addDays(today, 42),
    daily_minutes: prefs?.daily_study_target ?? 120,
    study_days: DAYS.filter((d) => !(prefs?.weekly_holidays ?? ["Sunday"]).includes(d)),
    start_time: prefs?.preferred_start_time?.slice(0, 5) ?? "18:00",
    session_minutes: 60,
    break_minutes: 10,
    revision_days: 3,
    subjects: [newSubject(0)],
  };
}

// Pasted syllabus text is precious; keep the draft for this tab if the page reloads.
function loadDraft(): Form | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Form) : null;
  } catch {
    return null;
  }
}

export function GeneratePlanPage() {
  const { data: me } = useMe();
  const { data: ai } = useAIStatus();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form>(() => loadDraft() ?? initialForm(me?.preferences));
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const create = useCreateProposal();
  const discard = useDiscardProposal();
  const approve = useApproveProposal();
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(form));
    } catch {
      /* storage unavailable: the draft just won't survive a reload */
    }
  }, [form]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);

  const topics = form.subjects.reduce((n, s) => n + topicCount(s), 0);
  const datesOk = form.end_date >= form.start_date && (!form.exam_date || form.exam_date > form.start_date);
  const canNext = [
    form.title.trim().length > 0 && datesOk,
    form.study_days.length > 0 && form.daily_minutes >= 30,
    form.subjects.every((s) => s.name.trim()) && topics > 0,
    false,
  ][step];

  const toRequest = (): PlanRequest => ({
    ...form,
    title: form.title.trim(),
    // The exam day itself is never a study day, so make sure the plan runs up to it.
    end_date: form.exam_date && form.exam_date > form.end_date ? form.exam_date : form.end_date,
    subjects: form.subjects.map(({ name, color, priority, difficulty, chapters }) => ({
      name: name.trim(),
      color,
      priority,
      difficulty,
      chapters: chapters.map((c) => ({ title: c.title?.trim() || null, topics: c.topics.filter((t) => t.title.trim()).map((t) => ({ ...t, title: t.title.trim() })) })),
    })),
  });

  const generate = () => {
    if (proposal?.status === "pending") discard.mutate(proposal.id);
    create.mutate(toRequest(), { onSuccess: (p) => { setProposal(p); setStep(3); } });
  };

  const backToEdit = () => {
    if (proposal) discard.mutate(proposal.id);
    setProposal(null);
    setStep(2);
  };

  const accept = () =>
    proposal &&
    approve.mutate(proposal.id, {
      onSuccess: ({ planner_id }) => {
        try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
        navigate(`/planner/${planner_id}?tab=schedule`, { replace: true });
      },
    });

  const toggleDay = (d: string) => set("study_days", form.study_days.includes(d) ? form.study_days.filter((x) => x !== d) : DAYS.filter((x) => x === d || form.study_days.includes(x)));

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-7">
      <Link to="/planner" className="-my-2.5 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={15} /> All planners</Link>

      <header className="sm-card relative flex items-center gap-4 overflow-clip bg-cream p-5">
        <span aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-sun/70" />
        <Mascot size={64} className="relative shrink-0" />
        <div className="relative">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold">Generate a study plan <Sparkles size={20} /></h2>
          <p className="text-sm text-ink/70">Answer a few questions and paste your syllabus. You'll see the full timetable before anything is saved.</p>
        </div>
      </header>

      <ol className="grid grid-cols-4 gap-2" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined} className="text-xs">
            <span className={clsx("mb-1.5 block h-1.5 rounded-full border border-line", i <= step ? "bg-accent" : "bg-surface")} />
            <span className={clsx("hidden sm:inline", i === step ? "font-semibold" : "text-muted")}>{i + 1}. {s}</span>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <section className="sm-card space-y-4 bg-surface p-5">
          <h3 className="font-display text-lg font-bold">What are you preparing for?</h3>
          <Field label="Plan name" value={form.title} maxLength={160} placeholder="e.g. Semester 5 end-sem exams" onChange={(e) => set("title", e.target.value)} />
          <Segmented<PlannerType> label="Type" value={form.planner_type} options={PLANNER_TYPES} onChange={(t) => set("planner_type", t)} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Start studying" type="date" value={form.start_date} min={todayISO()} onChange={(e) => set("start_date", e.target.value)} />
            <Field label="Exam date (optional)" type="date" value={form.exam_date ?? ""} min={addDays(form.start_date, 1)}
              onChange={(e) => set("exam_date", e.target.value || null)} hint="Study stops the day before; the last days become revision." />
            <Field label="Plan ends" type="date" value={form.end_date} min={form.start_date} onChange={(e) => set("end_date", e.target.value)} />
          </div>
          {!datesOk && <p role="alert" className="text-sm text-[#c0392b]">Check the dates: the plan must end after it starts, and the exam must be after the start.</p>}
        </section>
      )}

      {step === 1 && (
        <section className="sm-card space-y-5 bg-surface p-5">
          <h3 className="font-display text-lg font-bold">When can you study?</h3>
          <div className="space-y-1.5">
            <label htmlFor="daily" className="flex justify-between text-sm font-semibold">Time per study day <span>{fmtMinutes(form.daily_minutes)}</span></label>
            <input id="daily" type="range" min={30} max={480} step={15} value={form.daily_minutes} onChange={(e) => set("daily_minutes", +e.target.value)} className="w-full accent-[var(--accent)]" />
          </div>
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-semibold">Study days</legend>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((d) => (
                <button key={d} type="button" aria-pressed={form.study_days.includes(d)} onClick={() => toggleDay(d)}
                  className={clsx("rounded-full border-[1.5px] border-line px-3.5 py-1.5 text-sm", form.study_days.includes(d) ? "bg-sun font-semibold" : "bg-surface text-muted hover:bg-panel")}>
                  {d.slice(0, 3)}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Usual start time" type="time" value={form.start_time} onChange={(e) => set("start_time", e.target.value || "18:00")} />
            <Field label="Longest session (min)" type="number" min={20} max={180} step={5} value={form.session_minutes}
              onChange={(e) => set("session_minutes", Math.min(180, Math.max(20, +e.target.value || 60)))} hint="Longer topics are split into parts." />
            <Field label="Revision days before exam" type="number" min={0} max={14} value={form.revision_days} disabled={!form.exam_date}
              onChange={(e) => set("revision_days", Math.min(14, Math.max(0, +e.target.value || 0)))} hint={form.exam_date ? "The last day is a mock test." : "Add an exam date to use this."} />
          </div>
        </section>
      )}

      {step === 2 && (
        <div className="space-y-4">
          {form.subjects.map((s, i) => (
            <SubjectEditor
              key={s.key}
              subject={s}
              index={i}
              aiEnabled={!!ai?.ai_enabled}
              onChange={(next) => set("subjects", form.subjects.map((x) => (x.key === s.key ? next : x)))}
              onRemove={form.subjects.length > 1 ? () => set("subjects", form.subjects.filter((x) => x.key !== s.key)) : undefined}
            />
          ))}
          {form.subjects.length < 20 && (
            <button type="button" onClick={() => set("subjects", [...form.subjects, newSubject(form.subjects.length)])}
              className="flex h-14 w-full items-center justify-center gap-2 rounded-[1.25rem] border-2 border-dashed border-line/60 text-sm font-semibold text-muted hover:border-line hover:bg-panel hover:text-ink">
              <Plus size={18} /> Add another subject
            </button>
          )}
          {!canNext && <p className="text-sm text-muted">Give every subject a name and add at least one topic to continue.</p>}
        </div>
      )}

      {step === 3 && proposal && (
        <section className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border-[1.5px] border-line bg-sky px-4 py-3 text-sm">
            <ShieldCheck size={18} className="mt-0.5 shrink-0" />
            <p><b>Nothing has been saved yet.</b> Approving creates a new planner called “{proposal.request.title}” with these sessions. Your existing planners are not changed.</p>
          </div>
          <PlanPreview key={proposal.id} proposal={proposal} />
          <FormError error={approve.error} />
        </section>
      )}

      <FormError error={create.error} />

      <div className="flex items-center justify-between gap-3">
        {step > 0 ? (
          <Button variant="ghost" onClick={step === 3 ? backToEdit : () => setStep(step - 1)}><ArrowLeft size={16} /> {step === 3 ? "Back to edit" : "Back"}</Button>
        ) : <span />}
        {step < 2 && <Button disabled={!canNext} onClick={() => setStep(step + 1)}>Next <ArrowRight size={16} /></Button>}
        {step === 2 && <Button disabled={!canNext || create.isPending} onClick={generate}>{create.isPending ? "Building timetable…" : <>Preview my plan <ArrowRight size={16} /></>}</Button>}
        {step === 3 && proposal && (
          <Button disabled={!proposal.can_approve || approve.isPending} onClick={accept}>
            <Check size={16} /> {approve.isPending ? "Creating…" : "Approve & create planner"}
          </Button>
        )}
      </div>
    </div>
  );
}
