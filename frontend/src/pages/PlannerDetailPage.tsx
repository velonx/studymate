import clsx from "clsx";
import { Archive, ArrowLeft, BookmarkPlus, CalendarClock, Eraser, Pencil, Printer, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { ConfirmDialog, Dialog } from "../components/ui/Dialog";
import { Field, inputClass } from "../components/ui/Field";
import { Ring } from "../components/ui/Progress";
import { useDeletePlanner, usePlanner, usePlanners, useResetProgress, useSaveAsTemplate, useUpdatePlanner } from "../features/planner/hooks";
import { pct, typeMeta } from "../features/planner/meta";
import { PlannerForm } from "../features/planner/PlannerForm";
import { RoadmapView } from "../features/planner/RoadmapView";
import { SyllabusEditor } from "../features/planner/SyllabusEditor";
import { WeekSchedule } from "../features/planner/WeekSchedule";
import { daysBetween, fmt, todayISO } from "../lib/dates";

const TABS = [
  { id: "syllabus", label: "Subjects & topics" },
  { id: "roadmap", label: "Roadmap" },
  { id: "schedule", label: "Schedule" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export function PlannerDetailPage() {
  const { id = "" } = useParams();
  const { data: planner, isLoading } = usePlanner(id);
  const { data: planners = [] } = usePlanners();
  const [params, setParams] = useSearchParams();
  const tab: TabId = TABS.find((t) => t.id === params.get("tab"))?.id ?? "syllabus";
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const update = useUpdatePlanner(id);
  const remove = useDeletePlanner(id);
  const reset = useResetProgress(id);
  const saveTemplate = useSaveAsTemplate(id);
  const [templating, setTemplating] = useState(false);
  const [templateForm, setTemplateForm] = useState({ title: "", description: "", include_routine: false });
  const [resetting, setResetting] = useState(false);
  const [resetWhat, setResetWhat] = useState({ tasks: true, topics: true });
  const navigate = useNavigate();

  if (isLoading) return <div className="m-7 h-48 animate-pulse rounded-[1.25rem] bg-panel" />;
  if (!planner) {
    return (
      <div className="px-7 py-10">
        <p className="text-sm text-muted">This planner doesn't exist or was deleted.</p>
        <Link to="/planner" className="mt-3 inline-block text-sm font-semibold underline">Back to planners</Link>
      </div>
    );
  }

  const meta = typeMeta(planner.planner_type);
  const today = todayISO();
  const daysLeft = planner.exam_date ? daysBetween(today, planner.exam_date) : null;
  const totalDays = daysBetween(planner.start_date, planner.end_date) + 1;
  const elapsed = Math.min(Math.max(daysBetween(planner.start_date, today) + 1, 0), totalDays);
  const archived = planner.status === "archived" || planner.status === "completed";

  return (
    <div className="space-y-6 px-4 py-6 sm:px-7">
      <Link to="/planner" className="-my-2.5 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"><ArrowLeft size={15} /> All planners</Link>

      <header className={clsx("sm-card relative overflow-clip p-5 sm:p-6", meta.tint)}>
        <span aria-hidden className="pointer-events-none absolute -bottom-16 -right-10 h-48 w-48 rounded-full bg-surface/40" />
        <div className="relative flex flex-wrap items-start gap-5">
          <div className="min-w-0 flex-1 basis-72">
            <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
              <span className="rounded-full border-[1.5px] border-line bg-surface px-2.5 py-0.5">{meta.label}</span>
              {archived && <span className="rounded-full border-[1.5px] border-line bg-surface px-2.5 py-0.5 capitalize">{planner.status}</span>}
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">{planner.title}</h2>
            <p className="mt-1 text-sm text-ink/70">
              {fmt(planner.start_date)} – {fmt(planner.end_date, { day: "numeric", month: "short", year: "numeric" })} · day {elapsed} of {totalDays}
            </p>
            {planner.description && <p className="mt-2 max-w-xl text-sm">{planner.description}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => { update.reset(); setEditing(true); }}><Pencil size={14} /> Edit</Button>
              <Button variant="outline" size="sm" disabled={update.isPending} onClick={() => update.mutate({ status: archived ? "active" : "archived" })}>
                {archived ? <><RotateCcw size={14} /> Restore</> : <><Archive size={14} /> Archive</>}
              </Button>
              <Button variant="outline" size="sm" onClick={() => {
                saveTemplate.reset();
                setTemplateForm({ title: planner.title, description: planner.description ?? "", include_routine: false });
                setTemplating(true);
              }}><BookmarkPlus size={14} /> Save as template</Button>
              <Link to={`/planner/${planner.id}/print`}><Button variant="outline" size="sm"><Printer size={14} /> Print / PDF</Button></Link>
              <Button variant="ghost" size="sm" onClick={() => { reset.reset(); setResetting(true); }}><Eraser size={14} /> Reset progress</Button>
              <Button variant="ghost" size="sm" onClick={() => setDeleting(true)}><Trash2 size={14} /> Delete</Button>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {daysLeft !== null && (
              <div className="sm-card bg-surface px-4 py-3 text-center">
                <CalendarClock size={18} className="mx-auto" />
                <p className="font-display text-2xl font-bold leading-tight">{Math.max(daysLeft, 0)}</p>
                <p className="text-[11px] text-muted">{daysLeft >= 0 ? "days to exam" : "exam passed"}</p>
              </div>
            )}
            <div className="text-center">
              <Ring value={pct(planner.topics_done, planner.topics_total)} size={104} label="Syllabus completed" />
              <p className="text-[11px] font-semibold">Syllabus</p>
            </div>
            <div className="hidden text-center sm:block">
              <Ring value={pct(planner.tasks_done, planner.tasks_total)} size={104} label="Tasks completed" />
              <p className="text-[11px] font-semibold">Tasks</p>
            </div>
          </div>
        </div>
      </header>

      <div role="tablist" aria-label="Planner sections" className="flex gap-1 border-b-[1.5px] border-hairline">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setParams(t.id === "syllabus" ? {} : { tab: t.id }, { replace: true })}
            className={clsx("-mb-[1.5px] border-b-[3px] px-4 py-2.5 text-sm font-semibold transition", tab === t.id ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink")}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === "syllabus" && <SyllabusEditor planner={planner} />}
        {tab === "roadmap" && <RoadmapView planner={planner} />}
        {tab === "schedule" && <WeekSchedule plannerId={planner.id} planners={planners.length ? planners : [planner]} />}
      </div>

      <Dialog open={editing} onClose={() => setEditing(false)} title="Edit planner">
        <PlannerForm
          initial={planner}
          submitLabel="Save changes"
          busy={update.isPending}
          error={update.error}
          onSubmit={(v) => update.mutate(v, { onSuccess: () => setEditing(false) })}
        />
      </Dialog>
      <Dialog open={templating} onClose={() => setTemplating(false)} title="Save as template">
        {saveTemplate.isSuccess ? (
          <div className="space-y-3 text-sm" role="status">
            <p><b>“{saveTemplate.data.title}”</b> is saved in your templates: {saveTemplate.data.weeks} weeks, {saveTemplate.data.topics} topics, {saveTemplate.data.tasks} tasks.</p>
            <p className="text-muted">Use it from <b>Study Planner → Use a template</b>, or download it there to share with classmates.</p>
            <div className="flex justify-end gap-2">
              <Link to="/planner"><Button variant="outline">Go to templates</Button></Link>
              <Button onClick={() => setTemplating(false)}>Done</Button>
            </div>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); saveTemplate.mutate({ ...templateForm, title: templateForm.title.trim() }); }}>
            <p className="text-sm text-muted">
              Saves this plan's subjects, chapters, topics, week goals, tasks (by week and weekday), study rules and hour target, so you can start
              it again from any date. Your progress isn't included.
            </p>
            <Field label="Template name" required maxLength={160} data-autofocus value={templateForm.title} onChange={(e) => setTemplateForm({ ...templateForm, title: e.target.value })} />
            <div className="space-y-1.5">
              <label htmlFor="tpl-desc" className="block text-sm font-semibold">Description (optional)</label>
              <textarea id="tpl-desc" rows={2} maxLength={2000} value={templateForm.description} onChange={(e) => setTemplateForm({ ...templateForm, description: e.target.value })}
                className={clsx(inputClass, "h-auto py-2.5")} placeholder="Who is it for? e.g. Semester 5 CSE, office-hours friendly" />
            </div>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={templateForm.include_routine} onChange={(e) => setTemplateForm({ ...templateForm, include_routine: e.target.checked })}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]" />
              <span>Include my daily routine</span>
            </label>
            {saveTemplate.error && <p role="alert" className="rounded-xl border-[1.5px] border-line bg-rose px-3 py-2 text-sm">{saveTemplate.error.message}</p>}
            <div className="flex justify-end"><Button type="submit" disabled={saveTemplate.isPending || !templateForm.title.trim()}>{saveTemplate.isPending ? "Saving…" : "Save template"}</Button></div>
          </form>
        )}
      </Dialog>
      <Dialog open={resetting} onClose={() => setResetting(false)} title="Reset progress?" size="sm">
        <div className="space-y-3 text-sm">
          <p className="text-muted">Untick everything you've completed in “{planner.title}”. Your subjects, topics and tasks all stay; only their done status is cleared.</p>
          <label className="flex items-center gap-2.5">
            <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={resetWhat.tasks} onChange={(e) => setResetWhat({ ...resetWhat, tasks: e.target.checked })} />
            Tasks ({planner.tasks_done} done)
          </label>
          <label className="flex items-center gap-2.5">
            <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={resetWhat.topics} onChange={(e) => setResetWhat({ ...resetWhat, topics: e.target.checked })} />
            Syllabus topics ({planner.topics_done} completed)
          </label>
          <p className="text-xs text-muted">Tip: download your data from Settings first if you want a copy of this progress.</p>
          {reset.error && <p role="alert" className="rounded-xl border-[1.5px] border-line bg-rose px-3 py-2">{reset.error.message}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setResetting(false)}>Cancel</Button>
            <Button variant="danger" disabled={reset.isPending || (!resetWhat.tasks && !resetWhat.topics)}
              onClick={() => reset.mutate(resetWhat, { onSuccess: () => setResetting(false) })}>
              {reset.isPending ? "Resetting…" : "Reset"}
            </Button>
          </div>
        </div>
      </Dialog>
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        busy={remove.isPending}
        onConfirm={() => remove.mutate(undefined, { onSuccess: () => navigate("/planner", { replace: true }) })}
        title="Delete this planner?"
        body={<>“{planner.title}” and its {planner.subject_count} subjects and {planner.tasks_total} tasks will disappear from StudyMate. If you just want it out of the way, archive it instead.</>}
      />
    </div>
  );
}
