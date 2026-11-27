import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";

export type FocusMode = "countdown" | "stopwatch";

export interface FocusSession {
  id: string;
  status: "running" | "paused" | "finished";
  mode: FocusMode;
  planned_minutes: number | null;
  label: string | null;
  planner_id: string | null;
  subject_id: string | null;
  subject: string | null;
  subject_color: string | null;
  topic_id: string | null;
  topic: string | null;
  task_id: string | null;
  task_title: string | null;
  started_at: string;
  ended_at: string | null;
  base_seconds: number;
  resumed_at: string | null;
  server_now: string;
}

export interface FocusStartBody {
  mode: FocusMode;
  planned_minutes?: number | null;
  task_id?: string | null;
  planner_id?: string | null;
  subject_id?: string | null;
  topic_id?: string | null;
  label?: string | null;
}

export interface FinishResult {
  session: FocusSession;
  saved: boolean;
  task_completed: boolean;
}

export interface FocusSummary {
  today: string;
  today_seconds: number;
  range_seconds: number;
  sessions: number;
  longest_seconds: number;
  streak_days: number;
  by_day: { date: string; seconds: number }[];
  by_subject: { subject_id: string | null; name: string; color: string | null; seconds: number }[];
}

// Deliberately not in the offline cache whitelist: a live timer must always come from the server.
const ACTIVE = ["focus", "active"] as const;
const LAST = ["focus", "last"] as const; // the result of the session just finished, shown once on the Focus page

export function useActiveFocus() {
  return useQuery({ queryKey: ACTIVE, queryFn: () => api<FocusSession | null>("/focus/active"), refetchOnWindowFocus: true, staleTime: 0 });
}

export function useFocusSummary(days: number) {
  return useQuery({ queryKey: ["focus", "summary", days], queryFn: () => api<FocusSummary>(`/focus/summary?days=${days}`) });
}

export function useRecentFocus() {
  return useQuery({ queryKey: ["focus", "recent"], queryFn: () => api<FocusSession[]>("/focus/sessions?limit=15") });
}

export function useFocusActions() {
  const qc = useQueryClient();
  const stats = () => Promise.all([qc.invalidateQueries({ queryKey: ["focus", "summary"] }), qc.invalidateQueries({ queryKey: ["focus", "recent"] })]);
  const live = (s: FocusSession) => qc.setQueryData(ACTIVE, s);
  const post = <T,>(path: string, body?: unknown) => api<T>(path, { method: "POST", body });

  return {
    start: useMutation({ mutationFn: (b: FocusStartBody) => post<FocusSession>("/focus/sessions", b), onSuccess: live }),
    pause: useMutation({ mutationFn: (id: string) => post<FocusSession>(`/focus/sessions/${id}/pause`), onSuccess: live }),
    resume: useMutation({ mutationFn: (id: string) => post<FocusSession>(`/focus/sessions/${id}/resume`), onSuccess: live }),
    finish: useMutation({
      mutationFn: ({ id, complete_task }: { id: string; complete_task: boolean }) => post<FinishResult>(`/focus/sessions/${id}/finish`, { complete_task }),
      onSuccess: async (r) => {
        qc.setQueryData(ACTIVE, null);
        qc.setQueryData(LAST, r);
        await stats();
        if (r.task_completed) await Promise.all(["tasks", "planner", "planners", "dashboard"].map((k) => qc.invalidateQueries({ queryKey: [k] })));
      },
    }),
    discard: useMutation({
      mutationFn: (id: string) => api<void>(`/focus/sessions/${id}`, { method: "DELETE" }),
      onSuccess: async () => { qc.setQueryData(ACTIVE, null); await stats(); },
    }),
    remove: useMutation({ mutationFn: (id: string) => api<void>(`/focus/sessions/${id}`, { method: "DELETE" }), onSuccess: stats }),
  };
}

/** The session finished most recently (this visit). The finish button lives in a component that unmounts as the session ends, so the result is kept in the cache. */
export function useLastFinish() {
  const qc = useQueryClient();
  const { data } = useQuery<FinishResult | null>({ queryKey: LAST, queryFn: () => null, enabled: false, staleTime: Infinity, gcTime: Infinity });
  return { result: data ?? null, clear: () => qc.setQueryData(LAST, null) };
}
