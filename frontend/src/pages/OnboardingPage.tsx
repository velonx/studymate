import clsx from "clsx";
import { ArrowLeft, ArrowRight, Check, Clock, GraduationCap, Palette, Target } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Field, inputClass } from "../components/ui/Field";
import { Logo } from "../components/ui/Logo";
import { Mascot } from "../components/ui/Mascot";
import { useMe, useUpdateAccount } from "../features/auth/useAuth";
import { applyTheme, THEMES } from "../lib/theme";
import type { ThemeId } from "../lib/types";

const GOALS = ["Board exam preparation", "Semester exams", "Competitive exam (GATE, UPSC, SSC…)", "Placement preparation", "Learn a new skill", "Personal learning goal"];
const LEVELS = [
  ["school", "School"],
  ["undergraduate", "Undergraduate"],
  ["postgraduate", "Postgraduate"],
  ["competitive_exam", "Competitive aspirant"],
  ["skill_learning", "Skill learner"],
  ["self_learning", "Self-learner"],
] as const;
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const STEPS = ["Your goal", "About you", "Availability", "Look & feel"];

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={clsx("rounded-2xl border-[1.5px] border-line px-4 py-3 text-left text-sm font-medium transition", active ? "bg-sun shadow-[0_2px_0_var(--line)]" : "bg-surface hover:bg-panel")}
    >
      {children}
    </button>
  );
}

const poster = "font-['Bricolage_Grotesque',Outfit,system-ui,sans-serif] font-extrabold uppercase [font-stretch:75%] tracking-[-0.01em]";

/** The left side on wide screens: where you are, and a live summary of the plan being set up. */
function SidePanel({ step, form, hoursLabel }: { step: number; form: { learning_goal: string; education_level: string; course: string; daily_study_target: number; theme: ThemeId }; hoursLabel: string }) {
  const theme = THEMES.find((t) => t.id === form.theme);
  const level = LEVELS.find(([id]) => id === form.education_level)?.[1];
  const rows: { icon: typeof Target; label: string; value: React.ReactNode }[] = [
    { icon: Target, label: "Goal", value: form.learning_goal.trim() || "Not set yet" },
    { icon: GraduationCap, label: "You", value: [level, form.course.trim()].filter(Boolean).join(" · ") || "Not set yet" },
    { icon: Clock, label: "Daily target", value: step >= 2 ? hoursLabel : "Set in step 3" },
    { icon: Palette, label: "Look", value: theme ? <span className="inline-flex items-center gap-2">{theme.name}<span className="inline-grid grid-cols-2 overflow-hidden rounded border border-ink">{theme.swatch.map((c) => <span key={c} className="h-3 w-3" style={{ background: c }} />)}</span></span> : "Not set yet" },
  ];
  return (
    <aside className="relative hidden flex-col justify-between gap-10 overflow-hidden bg-accent p-10 text-on-accent lg:flex 2xl:p-14">
      <span aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-on-accent/10" />
      <span aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-on-accent/10" />
      <div className="relative">
        <span className="inline-flex rounded-full bg-surface px-3 py-1.5 text-ink shadow-sm"><Logo /></span>
        <h1 className={`${poster} mt-10 text-[clamp(2.75rem,5vw,5rem)] leading-[0.88]`}>Let's build<br />your plan</h1>
        <p className="mt-4 max-w-sm text-sm font-medium opacity-90">Four quick questions so StudyMate can shape a plan that fits your goal and your day. It takes about a minute.</p>
        <ol className="mt-10 space-y-4" aria-label="Progress">
          {STEPS.map((label, i) => (
            <li key={label} className="flex items-center gap-4">
              <span className={clsx("grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-ink text-sm font-extrabold", i < step ? "bg-ink text-surface" : i === step ? "bg-surface text-ink" : "bg-transparent text-on-accent opacity-70")}>
                {i < step ? <Check size={16} strokeWidth={3.5} /> : i + 1}
              </span>
              <span className={clsx("text-base", i === step ? "font-extrabold" : "font-medium opacity-80")}>{label}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="relative rounded-[1.5rem] border-[3px] border-ink bg-cream p-5 text-ink shadow-[5px_5px_0_var(--ink)]">
        <p className={`${poster} text-xl leading-none text-accent`}>Your plan so far</p>
        <dl className="mt-3 space-y-2.5 text-sm">
          {rows.map((r) => (
            <div key={r.label} className="flex items-start gap-3">
              <r.icon size={16} strokeWidth={2.4} aria-hidden className="mt-0.5 shrink-0" />
              <dt className="sr-only">{r.label}</dt>
              <dd className="min-w-0 break-words font-semibold">{r.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </aside>
  );
}

export function OnboardingPage() {
  const { data: me } = useMe();
  const update = useUpdateAccount();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    learning_goal: me?.profile.learning_goal ?? "",
    education_level: me?.profile.education_level ?? "",
    institution: me?.profile.institution ?? "",
    course: me?.profile.course ?? "",
    semester: me?.profile.semester ?? "",
    daily_study_target: me?.preferences.daily_study_target ?? 120,
    preferred_start_time: "18:00",
    preferred_end_time: "21:00",
    weekly_holidays: me?.preferences.weekly_holidays ?? ["Sunday"],
    theme: (me?.preferences.theme ?? "sunny") as ThemeId,
  });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const canNext = [form.learning_goal.trim().length > 2, !!form.education_level, form.daily_study_target >= 15, true][step];

  const finish = () => {
    update.mutate(
      {
        preferences: {
          daily_study_target: form.daily_study_target,
          preferred_start_time: form.preferred_start_time || null,
          preferred_end_time: form.preferred_end_time || null,
          weekly_holidays: form.weekly_holidays,
          theme: form.theme,
        },
        profile: {
          learning_goal: form.learning_goal.trim(),
          education_level: form.education_level,
          institution: form.institution || null,
          course: form.course || null,
          semester: form.semester || null,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          onboarding_completed: true,
        },
      },
      { onSuccess: () => navigate("/dashboard", { replace: true }) },
    );
  };

  const firstName = me?.profile.full_name.split(" ")[0];
  const hours = Math.floor(form.daily_study_target / 60);
  const mins = form.daily_study_target % 60;

  return (
    <div className="min-h-dvh lg:p-4">
      <div className="mx-auto grid min-h-dvh max-w-[1600px] overflow-hidden bg-surface lg:min-h-[calc(100dvh-2rem)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:rounded-[28px] lg:shadow-[0_20px_60px_-30px_rgba(0,0,0,.35)]">
        <SidePanel step={step} form={form} hoursLabel={`${hours ? `${hours}h ` : ""}${mins ? `${mins}m` : ""}`.trim()} />
        <div className="flex flex-col justify-center px-4 py-8 sm:px-10 lg:px-14 lg:py-12 2xl:px-24">
        <div className="mx-auto w-full max-w-2xl 2xl:max-w-3xl">
        <div className="flex items-center justify-between lg:hidden">
          <Logo />
          <span className="text-sm text-muted">Step {step + 1} of {STEPS.length}</span>
        </div>
        <ol className="mt-6 grid grid-cols-4 gap-2 lg:hidden" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s} className="space-y-1.5">
              <div className={clsx("h-2 rounded-full border-[1.5px] border-line", i <= step ? "bg-accent" : "bg-surface")} />
              <span className={clsx("hidden text-xs sm:block", i === step ? "font-semibold" : "text-muted")}>{s}</span>
            </li>
          ))}
        </ol>

        <div className="mt-8 flex items-start gap-4 lg:mt-0">
          <Mascot size={52} />
          <div className="sm-card bg-cream px-4 py-3 text-sm">
            {[
              <>Hi {firstName}! What are you working towards?</>,
              <>Tell me a little about where you study.</>,
              <>How much time can you realistically give each day? Being honest makes your plan achievable.</>,
              <>Last one — pick a look for your workspace. You can change it any time.</>,
            ][step]}
          </div>
        </div>

        <div className="mt-8">
          {step === 0 && (
            <div className="space-y-4">
              <div className="grid gap-2.5 sm:grid-cols-2">
                {GOALS.map((g) => <Chip key={g} active={form.learning_goal === g} onClick={() => set("learning_goal", g)}>{g}</Chip>)}
              </div>
              <Field label="Or describe it in your own words" placeholder="e.g. Crack GATE CSE 2027" value={form.learning_goal} onChange={(e) => set("learning_goal", e.target.value)} maxLength={500} />
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {LEVELS.map(([id, label]) => <Chip key={id} active={form.education_level === id} onClick={() => set("education_level", id)}>{label}</Chip>)}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Course / class" placeholder="e.g. BTech CSE, Class 12" value={form.course} onChange={(e) => set("course", e.target.value)} />
                <Field label="Semester / year (optional)" placeholder="e.g. 5" value={form.semester} onChange={(e) => set("semester", e.target.value)} />
              </div>
              <Field label="Institution (optional)" value={form.institution} onChange={(e) => set("institution", e.target.value)} />
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <label htmlFor="target" className="flex items-baseline justify-between text-sm font-semibold">
                  Daily study target
                  <span className="font-display text-2xl">{hours ? `${hours}h ` : ""}{mins ? `${mins}m` : ""}</span>
                </label>
                <input id="target" type="range" min={15} max={600} step={15} value={form.daily_study_target} onChange={(e) => set("daily_study_target", +e.target.value)} className="mt-3 w-full accent-[var(--accent)]" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold" htmlFor="st">Usually start at</label>
                  <input id="st" type="time" className={inputClass} value={form.preferred_start_time} onChange={(e) => set("preferred_start_time", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold" htmlFor="et">Usually finish by</label>
                  <input id="et" type="time" className={inputClass} value={form.preferred_end_time} onChange={(e) => set("preferred_end_time", e.target.value)} />
                </div>
              </div>
              <fieldset>
                <legend className="text-sm font-semibold">Rest days</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {DAYS.map((d) => {
                    const on = form.weekly_holidays.includes(d);
                    return (
                      <button key={d} type="button" aria-pressed={on} onClick={() => set("weekly_holidays", on ? form.weekly_holidays.filter((x) => x !== d) : [...form.weekly_holidays, d])}
                        className={clsx("h-10 w-12 rounded-xl border-[1.5px] border-line text-sm font-semibold", on ? "bg-accent text-on-accent" : "bg-surface hover:bg-panel")}>
                        {d.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {THEMES.map((t) => (
                <button key={t.id} type="button" aria-pressed={form.theme === t.id} onClick={() => { set("theme", t.id); applyTheme(t.id); }}
                  className={clsx("flex items-center gap-3 rounded-2xl border-[1.5px] border-line p-3 text-left transition", form.theme === t.id ? "bg-nav-active shadow-[0_2px_0_var(--line)]" : "hover:bg-panel")}>
                  <span className="grid shrink-0 grid-cols-2 overflow-hidden rounded-lg border-[1.5px] border-line">
                    {t.swatch.map((c) => <span key={c} className="h-4 w-4" style={{ background: c }} />)}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{t.name}</span>
                    <span className="block truncate text-xs text-muted">{t.blurb}</span>
                  </span>
                  {form.theme === t.id && <Check size={18} className="ml-auto shrink-0" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {update.error && <p role="alert" className="mt-6 rounded-xl border-[1.5px] border-line bg-rose px-3 py-2 text-sm">{update.error.message}</p>}

        <div className="mt-10 flex items-center justify-between">
          <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0} className={step === 0 ? "invisible" : ""}>
            <ArrowLeft size={16} /> Back
          </Button>
          {step < STEPS.length - 1 ? (
            <Button onClick={() => setStep((s) => s + 1)} disabled={!canNext}>Next <ArrowRight size={16} /></Button>
          ) : (
            <Button onClick={finish} disabled={update.isPending}>{update.isPending ? "Saving…" : "Go to my dashboard"} <ArrowRight size={16} /></Button>
          )}
        </div>
        </div>
        </div>
      </div>
    </div>
  );
}
