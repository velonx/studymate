import { Trash2 } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "../../components/ui/Button";
import { FormError, Segmented } from "../../components/ui/Dialog";
import { Field, inputClass } from "../../components/ui/Field";
import type { PlannerSummary, Priority, TaskDetail } from "../../lib/types";
import { useCreateTask, useDeleteTask, usePlanner, useUpdateTask, type TaskInput } from "./hooks";
import { PRIORITIES } from "./meta";

const DURATIONS = [15, 30, 45, 60, 90, 120, 180];

function Select({ label, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold">{label}</label>
      <select id={id} className={inputClass} {...props}>{children}</select>
    </div>
  );
}

export function TaskForm({
  task,
  date,
  plannerId,
  planners,
  onDone,
}: {
  task?: TaskDetail;
  date: string;
  /** Fixed planner (planner page) — otherwise the student picks one from `planners`. */
  plannerId?: string;
  planners: PlannerSummary[];
  onDone: () => void;
}) {
  const create = useCreateTask();
  const update = useUpdateTask();
  const remove = useDeleteTask();
  const [v, setV] = useState<TaskInput>({
    planner_id: task?.planner_id ?? plannerId ?? planners[0]?.id ?? "",
    subject_id: task?.subject_id ?? null,
    topic_id: task?.topic_id ?? null,
    title: task?.title ?? "",
    description: task?.description ?? null,
    scheduled_date: task?.scheduled_date ?? date,
    start_time: task?.start_time?.slice(0, 5) ?? null,
    duration_minutes: task?.duration_minutes ?? 45,
    priority: task?.priority ?? "medium",
  });
  const { data: planner } = usePlanner(v.planner_id || undefined);
  const subject = planner?.subjects.find((s) => s.id === v.subject_id);
  const plannerRange = planners.find((p) => p.id === v.planner_id) ?? planner;
  const durations = DURATIONS.includes(v.duration_minutes) ? DURATIONS : [...DURATIONS, v.duration_minutes].sort((a, b) => a - b);

  const set = <K extends keyof TaskInput>(k: K, value: TaskInput[K]) => setV((p) => ({ ...p, [k]: value }));

  const pickTopic = (topicId: string) => {
    const topic = subject?.topics.find((t) => t.id === topicId);
    setV((p) => ({
      ...p,
      topic_id: topicId || null,
      // Suggest a title from the topic, but never overwrite one the student typed.
      title: p.title.trim() || !topic ? p.title : `Study: ${topic.title}`,
      duration_minutes: topic?.estimated_minutes ?? p.duration_minutes,
    }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = { ...v, title: v.title.trim(), description: v.description?.trim() || null, start_time: v.start_time || null };
    if (task) update.mutate({ id: task.id, ...body }, { onSuccess: onDone });
    else create.mutate(body, { onSuccess: onDone });
  };

  const mutation = task ? update : create;

  return (
    <form onSubmit={submit} className="space-y-4">
      {!plannerId && !task && (
        <Select label="Planner" required value={v.planner_id} onChange={(e) => setV((p) => ({ ...p, planner_id: e.target.value, subject_id: null, topic_id: null }))}>
          {planners.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </Select>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Subject" value={v.subject_id ?? ""} onChange={(e) => setV((p) => ({ ...p, subject_id: e.target.value || null, topic_id: null }))}>
          <option value="">No subject</option>
          {planner?.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
        <Select label="Topic" value={v.topic_id ?? ""} disabled={!subject?.topics.length} onChange={(e) => pickTopic(e.target.value)}>
          <option value="">{subject ? (subject.topics.length ? "Any topic" : "No topics yet") : "Pick a subject first"}</option>
          {subject && [{ id: null, title: subject.chapters.length ? "Other topics" : "" }, ...subject.chapters].map((c) => {
            const options = subject.topics
              .filter((t) => t.chapter_id === c.id)
              .map((t) => <option key={t.id} value={t.id}>{t.status === "completed" ? "✓ " : ""}{t.title}</option>);
            if (!options.length) return null;
            return c.title ? <optgroup key={c.id ?? "none"} label={c.title}>{options}</optgroup> : options;
          })}
        </Select>
      </div>
      <Field label="What will you do?" required maxLength={200} data-autofocus={!task || undefined} value={v.title} placeholder="e.g. Solve 10 normalization questions"
        onChange={(e) => set("title", e.target.value)} />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Field label="Date" type="date" required value={v.scheduled_date} min={plannerRange?.start_date} max={plannerRange?.end_date}
          onChange={(e) => set("scheduled_date", e.target.value)} />
        <Field label="Start (optional)" type="time" value={v.start_time ?? ""} onChange={(e) => set("start_time", e.target.value || null)} />
        <Select label="Duration" value={v.duration_minutes} onChange={(e) => set("duration_minutes", +e.target.value)}>
          {durations.map((d) => <option key={d} value={d}>{d < 60 ? `${d} min` : `${d / 60} h`.replace(".5 h", "½ h")}</option>)}
        </Select>
      </div>
      <Segmented<Priority> label="Priority" value={v.priority as Priority} options={PRIORITIES} onChange={(p) => set("priority", p)} />
      <FormError error={mutation.error ?? remove.error} />
      <div className="flex items-center gap-2">
        {task && (
          <Button type="button" variant="ghost" size="sm" className="text-[#c0392b]" disabled={remove.isPending}
            onClick={() => remove.mutate(task.id, { onSuccess: onDone })}>
            <Trash2 size={15} /> Delete
          </Button>
        )}
        <Button type="submit" className="ml-auto" disabled={mutation.isPending || !v.planner_id}>
          {mutation.isPending ? "Saving…" : task ? "Save task" : "Add task"}
        </Button>
      </div>
    </form>
  );
}
