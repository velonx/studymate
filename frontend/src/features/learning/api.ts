import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { api } from "../../lib/api";

export type NoteKind = "note" | "revision" | "reflection";
export type MistakeStatus = "new" | "reviewing" | "mastered";

export interface Links {
  planner_id: string | null;
  subject_id: string | null;
  topic_id: string | null;
}

export interface LinkNames extends Links {
  planner: string | null;
  subject: string | null;
  subject_color: string | null;
  topic: string | null;
}

export interface Note extends LinkNames {
  id: string;
  kind: NoteKind;
  title: string;
  content: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface Mistake extends LinkNames {
  id: string;
  question: string;
  my_answer: string | null;
  correct_explanation: string;
  source: string | null;
  review_status: MistakeStatus;
  review_count: number;
  last_reviewed_at: string | null;
  created_at: string;
}

export interface WeekTopic {
  id: string;
  title: string;
  subject: string;
  subject_color: string;
}

export interface WeeklyReview {
  id: string;
  planner_id: string;
  week_start: string;
  weak_topics: WeekTopic[];
  went_well: string;
  next_week_priorities: string;
  rating: number | null;
  confusing: string;
  actual_minutes: number | null;
  planned_minutes: number;
  completed_minutes: number;
  tasks_planned: number;
  tasks_completed: number;
  updated_at: string;
}

export interface WeekReviewPage {
  summary: {
    planner_id: string;
    planner_title: string;
    week_start: string;
    week_end: string;
    week_number: number;
    planned_minutes: number;
    completed_minutes: number;
    tasks_planned: number;
    tasks_completed: number;
    missed_tasks: string[];
    studied_topics: WeekTopic[];
    open_mistakes: number;
  };
  review: WeeklyReview | null;
  all_topics: WeekTopic[];
}

export interface AnalyticsOverview {
  start: string;
  end: string;
  days: { date: string; minutes: number; tasks: number }[];
  total_minutes: number;
  tasks_completed: number;
  tasks_due: number;
  completion_rate: number;
  active_days: number;
  consistency: number;
  streak_days: number;
  best_streak: number;
  missed_tasks: number;
  syllabus_completion: number;
  weekday_minutes: number[];
  open_mistakes: number;
  mastered_mistakes: number;
}

export interface SubjectAnalytics {
  subject_id: string;
  name: string;
  color: string;
  planner: string;
  planned_minutes: number;
  completed_minutes: number;
  tasks_total: number;
  tasks_done: number;
  tasks_missed: number;
  topics_total: number;
  topics_done: number;
  open_mistakes: number;
}

const qs = (params: Record<string, string | null | undefined>) => {
  const p = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => !!e[1]));
  return p.size ? `?${p}` : "";
};

/** Mutations here can move dashboard and analytics numbers, so refresh them all. */
function useInvalidate(...roots: string[]) {
  const qc = useQueryClient();
  return () => Promise.all([...roots, "analytics", "dashboard"].map((r) => qc.invalidateQueries({ queryKey: [r] })));
}

export const useNotes = (filters: { q?: string; kind?: NoteKind | null }) =>
  useQuery({ queryKey: ["notes", filters], queryFn: () => api<Note[]>(`/notes${qs({ q: filters.q, kind: filters.kind })}`), placeholderData: keepPreviousData });

export function useSaveNote() {
  const invalidate = useInvalidate("notes");
  return useMutation({
    mutationFn: ({ id, ...body }: Partial<Note> & { id?: string }) =>
      id ? api<Note>(`/notes/${id}`, { method: "PATCH", body }) : api<Note>("/notes", { method: "POST", body }),
    onSuccess: invalidate,
  });
}

export function useDeleteNote() {
  const invalidate = useInvalidate("notes");
  return useMutation({ mutationFn: (id: string) => api<void>(`/notes/${id}`, { method: "DELETE" }), onSuccess: invalidate });
}

export const useMistakes = (filters: { q?: string; subject_id?: string | null }) =>
  useQuery({
    queryKey: ["mistakes", filters],
    queryFn: () => api<Mistake[]>(`/mistakes${qs({ q: filters.q, subject_id: filters.subject_id })}`),
    placeholderData: keepPreviousData,
  });

export function useSaveMistake() {
  const invalidate = useInvalidate("mistakes");
  return useMutation({
    mutationFn: ({ id, ...body }: Partial<Mistake> & { id?: string }) =>
      id ? api<Mistake>(`/mistakes/${id}`, { method: "PATCH", body }) : api<Mistake>("/mistakes", { method: "POST", body }),
    onSuccess: invalidate,
  });
}

export function useReviewMistake() {
  const invalidate = useInvalidate("mistakes");
  return useMutation({
    mutationFn: ({ id, got_it_right }: { id: string; got_it_right: boolean }) => api<Mistake>(`/mistakes/${id}/review`, { method: "POST", body: { got_it_right } }),
    onSuccess: invalidate,
  });
}

export function useDeleteMistake() {
  const invalidate = useInvalidate("mistakes");
  return useMutation({ mutationFn: (id: string) => api<void>(`/mistakes/${id}`, { method: "DELETE" }), onSuccess: invalidate });
}

export const useReviewWeek = (plannerId: string | undefined, weekStart: string) =>
  useQuery({
    queryKey: ["weekly-review", plannerId, weekStart],
    queryFn: () => api<WeekReviewPage>(`/weekly-reviews/week${qs({ planner_id: plannerId, week_start: weekStart })}`),
    enabled: !!plannerId,
  });

export const usePastReviews = (plannerId: string | undefined) =>
  useQuery({ queryKey: ["weekly-reviews", plannerId], queryFn: () => api<WeeklyReview[]>(`/weekly-reviews${qs({ planner_id: plannerId })}`), enabled: !!plannerId });

export function useSaveReview() {
  const invalidate = useInvalidate("weekly-review", "weekly-reviews");
  return useMutation({
    mutationFn: (body: {
      planner_id: string; week_start: string; weak_topic_ids: string[]; went_well: string; next_week_priorities: string;
      rating: number | null; confusing: string; actual_minutes: number | null;
    }) =>
      api<WeeklyReview>("/weekly-reviews", { method: "PUT", body }),
    onSuccess: invalidate,
  });
}

export const useAnalyticsOverview = (days: number) =>
  useQuery({ queryKey: ["analytics", "overview", days], queryFn: () => api<AnalyticsOverview>(`/analytics/overview?days=${days}`), placeholderData: keepPreviousData });

export const useSubjectAnalytics = () => useQuery({ queryKey: ["analytics", "subjects"], queryFn: () => api<SubjectAnalytics[]>("/analytics/subjects") });
