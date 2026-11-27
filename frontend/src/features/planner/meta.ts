import type { PlannerType, Priority, TopicStatus } from "../../lib/types";

export const PLANNER_TYPES: { value: PlannerType; label: string; tint: string }[] = [
  { value: "exam", label: "Exam prep", tint: "bg-rose" },
  { value: "semester", label: "Semester", tint: "bg-sky" },
  { value: "skill_learning", label: "Skill", tint: "bg-peach" },
  { value: "personal", label: "Personal", tint: "bg-cream" },
];

export const typeMeta = (t: PlannerType) => PLANNER_TYPES.find((p) => p.value === t) ?? PLANNER_TYPES[3];

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

// Mid-light pastels that keep dark ink text readable in every theme.
export const SUBJECT_COLORS = ["#FFD66B", "#F7A072", "#FFB3B3", "#C9B6FF", "#A8D8FF", "#9EE0C0", "#D9E88A", "#E7C9A9"];

export const TOPIC_STATUS: Record<TopicStatus, { label: string; next: TopicStatus }> = {
  not_started: { label: "Not started", next: "in_progress" },
  in_progress: { label: "In progress", next: "completed" },
  completed: { label: "Completed", next: "not_started" },
};

export const pct = (done: number, total: number) => (total ? Math.round((done * 100) / total) : 0);
