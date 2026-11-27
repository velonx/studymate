import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { FormError, Segmented } from "../../components/ui/Dialog";
import { Field, inputClass } from "../../components/ui/Field";
import { addDays, todayISO } from "../../lib/dates";
import type { PlannerSummary, PlannerType } from "../../lib/types";
import { PLANNER_TYPES } from "./meta";

export type PlannerFormValues = Pick<PlannerSummary, "title" | "description" | "planner_type" | "start_date" | "end_date" | "exam_date">;

export function PlannerForm({
  initial,
  submitLabel,
  busy,
  error,
  onSubmit,
}: {
  initial?: PlannerFormValues;
  submitLabel: string;
  busy: boolean;
  error: Error | null;
  onSubmit: (v: PlannerFormValues) => void;
}) {
  const today = todayISO();
  const [v, setV] = useState<PlannerFormValues>(
    initial ?? { title: "", description: "", planner_type: "semester", start_date: today, end_date: addDays(today, 41), exam_date: null },
  );
  const set = <K extends keyof PlannerFormValues>(k: K, value: PlannerFormValues[K]) => setV((p) => ({ ...p, [k]: value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit({ ...v, title: v.title.trim(), description: v.description?.trim() || null, exam_date: v.exam_date || null });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Planner name" value={v.title} required maxLength={160} data-autofocus placeholder="e.g. BTech Semester 5 Preparation"
        onChange={(e) => set("title", e.target.value)} />
      <Segmented<PlannerType> label="Type" value={v.planner_type} options={PLANNER_TYPES} onChange={(t) => set("planner_type", t)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Starts" type="date" required value={v.start_date} onChange={(e) => set("start_date", e.target.value)} />
        <Field label="Ends" type="date" required min={v.start_date} value={v.end_date} onChange={(e) => set("end_date", e.target.value)} />
      </div>
      <Field label="Exam date (optional)" type="date" min={v.start_date} value={v.exam_date ?? ""}
        hint="Shown as a countdown on your dashboard." onChange={(e) => set("exam_date", e.target.value || null)} />
      <div className="space-y-1.5">
        <label htmlFor="planner-desc" className="block text-sm font-semibold">Notes (optional)</label>
        <textarea id="planner-desc" rows={2} maxLength={2000} value={v.description ?? ""} onChange={(e) => set("description", e.target.value)}
          className={`${inputClass} h-auto py-2.5`} placeholder="What is this plan for?" />
      </div>
      <FormError error={error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : submitLabel}</Button>
      </div>
    </form>
  );
}
