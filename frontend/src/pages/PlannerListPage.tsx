import clsx from "clsx";
import { ArrowRight, CalendarClock, LayoutTemplate, Plus, Sparkles } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Dialog } from "../components/ui/Dialog";
import { Mascot } from "../components/ui/Mascot";
import { ProgressBar } from "../components/ui/Progress";
import { useCreatePlanner, usePlanners } from "../features/planner/hooks";
import { pct, typeMeta } from "../features/planner/meta";
import { PlannerForm } from "../features/planner/PlannerForm";
import { TemplatePicker } from "../features/planner/TemplatePicker";
import { daysBetween, fmt, todayISO } from "../lib/dates";
import type { PlannerSummary } from "../lib/types";

function PlannerCard({ p }: { p: PlannerSummary }) {
  const meta = typeMeta(p.planner_type);
  const daysLeft = p.exam_date ? daysBetween(todayISO(), p.exam_date) : null;
  const topics = pct(p.topics_done, p.topics_total);
  const tasks = pct(p.tasks_done, p.tasks_total);

  return (
    <Link to={`/planner/${p.id}`} className={clsx("sm-card group relative block overflow-clip p-5 transition hover:-translate-y-0.5", meta.tint)}>
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-surface/40" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="rounded-full border-[1.5px] border-line bg-surface px-2.5 py-0.5 text-[11px] font-semibold">{meta.label}</span>
          <h3 className="mt-2.5 truncate font-display text-lg font-bold">{p.title}</h3>
          <p className="text-xs text-ink/70">{fmt(p.start_date)} – {fmt(p.end_date, { day: "numeric", month: "short", year: "numeric" })}</p>
        </div>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-[1.5px] border-line bg-surface transition group-hover:bg-sun">
          <ArrowRight size={16} />
        </span>
      </div>
      <dl className="relative mt-5 space-y-3 text-xs">
        <div>
          <div className="mb-1 flex justify-between"><dt className="font-semibold">Syllabus</dt><dd>{p.topics_done}/{p.topics_total} topics</dd></div>
          <ProgressBar value={topics} label={`${p.title} syllabus progress`} />
        </div>
        <div>
          <div className="mb-1 flex justify-between"><dt className="font-semibold">Tasks</dt><dd>{p.tasks_done}/{p.tasks_total} done</dd></div>
          <ProgressBar value={tasks} label={`${p.title} task progress`} />
        </div>
      </dl>
      <div className="relative mt-4 flex flex-wrap gap-2 text-[11px] font-semibold">
        <span className="rounded-full bg-surface/80 px-2.5 py-1">{p.subject_count} {p.subject_count === 1 ? "subject" : "subjects"}</span>
        {daysLeft !== null && daysLeft >= 0 && (
          <span className="flex items-center gap-1 rounded-full bg-surface/80 px-2.5 py-1"><CalendarClock size={12} /> Exam in {daysLeft} {daysLeft === 1 ? "day" : "days"}</span>
        )}
        {p.status !== "active" && <span className="rounded-full bg-surface/80 px-2.5 py-1 capitalize">{p.status}</span>}
      </div>
    </Link>
  );
}

export function PlannerListPage() {
  const { data: planners, isLoading } = usePlanners();
  const [creating, setCreating] = useState(false);
  const [picking, setPicking] = useState(false);
  const create = useCreatePlanner();
  const navigate = useNavigate();

  const current = planners?.filter((p) => p.status === "active" || p.status === "draft") ?? [];
  const past = planners?.filter((p) => p.status === "completed" || p.status === "archived") ?? [];

  return (
    <div className="space-y-6 px-4 py-6 sm:px-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold lg:hidden">Study Planner</h2>
          <p className="text-sm text-muted">Plan your subjects, break them into topics, then schedule the work day by day.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/planner/generate"><Button><Sparkles size={16} /> Generate a plan</Button></Link>
          <Button variant="outline" onClick={() => setPicking(true)}><LayoutTemplate size={16} /> Use a template</Button>
          <Button variant="outline" onClick={() => { create.reset(); setCreating(true); }}><Plus size={16} /> Blank planner</Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="sm-card h-56 animate-pulse bg-panel" />)}
        </div>
      ) : current.length === 0 && past.length === 0 ? (
        <div className="sm-card mx-auto max-w-lg bg-cream p-8 text-center">
          <Mascot size={80} className="mx-auto" />
          <h3 className="mt-4 font-display text-xl font-bold">No planners yet</h3>
          <p className="mt-1 text-sm text-muted">Start with your exam or semester: add its subjects and topics, then schedule study sessions.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link to="/planner/generate"><Button><Sparkles size={16} /> Generate a plan</Button></Link>
            <Button variant="outline" onClick={() => setPicking(true)}><LayoutTemplate size={16} /> Use a template</Button>
            <Button variant="outline" onClick={() => setCreating(true)}><Plus size={16} /> Start blank</Button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {current.map((p) => <PlannerCard key={p.id} p={p} />)}
          </div>
          {past.length > 0 && (
            <section>
              <h3 className="mb-3 font-display font-bold text-muted">Completed & archived</h3>
              <div className="grid gap-5 opacity-80 sm:grid-cols-2 xl:grid-cols-3">
                {past.map((p) => <PlannerCard key={p.id} p={p} />)}
              </div>
            </section>
          )}
        </>
      )}

      <Dialog open={picking} onClose={() => setPicking(false)} title="Start from a template" size="lg">
        {picking && <TemplatePicker />}
      </Dialog>
      <Dialog open={creating} onClose={() => setCreating(false)} title="New planner">
        <PlannerForm
          submitLabel="Create planner"
          busy={create.isPending}
          error={create.error}
          onSubmit={(v) => create.mutate(v, { onSuccess: (p) => navigate(`/planner/${p.id}`) })}
        />
      </Dialog>
    </div>
  );
}
