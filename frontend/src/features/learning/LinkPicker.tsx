import { useId } from "react";
import { inputClass } from "../../components/ui/Field";
import { usePlanner, usePlanners } from "../planner/hooks";
import type { Links } from "./api";

/** Optional planner → subject → topic link; changing a parent clears its children. */
export function LinkPicker({ value, onChange }: { value: Links; onChange: (v: Links) => void }) {
  const { data: planners = [] } = usePlanners();
  const { data: planner } = usePlanner(value.planner_id ?? undefined);
  const subject = planner?.subjects.find((s) => s.id === value.subject_id);
  const ids = { p: useId(), s: useId(), t: useId() };
  const live = planners.filter((p) => p.status !== "archived" || p.id === value.planner_id);

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="space-y-1.5">
        <label htmlFor={ids.p} className="block text-sm font-semibold">Planner</label>
        <select id={ids.p} className={inputClass} value={value.planner_id ?? ""} onChange={(e) => onChange({ planner_id: e.target.value || null, subject_id: null, topic_id: null })}>
          <option value="">None</option>
          {live.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor={ids.s} className="block text-sm font-semibold">Subject</label>
        <select id={ids.s} className={inputClass} disabled={!planner} value={value.subject_id ?? ""} onChange={(e) => onChange({ ...value, subject_id: e.target.value || null, topic_id: null })}>
          <option value="">{planner ? "Any subject" : "Pick a planner"}</option>
          {planner?.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor={ids.t} className="block text-sm font-semibold">Topic</label>
        <select id={ids.t} className={inputClass} disabled={!subject?.topics.length} value={value.topic_id ?? ""} onChange={(e) => onChange({ ...value, topic_id: e.target.value || null })}>
          <option value="">{subject ? "Any topic" : "Pick a subject"}</option>
          {subject?.topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
      </div>
    </div>
  );
}

export function LinkBadge({ subject, subject_color, topic, planner }: { subject: string | null; subject_color: string | null; topic: string | null; planner?: string | null }) {
  if (!subject && !planner) return null;
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] font-semibold">
      <span className="h-2 w-2 shrink-0 rounded-full border border-line" style={{ background: subject_color ?? "var(--hairline)" }} />
      <span className="truncate">{subject ? (topic ? `${subject} · ${topic}` : subject) : planner}</span>
    </span>
  );
}
