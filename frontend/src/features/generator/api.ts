import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { PlannerType, Priority } from "../../lib/types";

export interface TopicDraft {
  title: string;
  estimated_minutes: number;
}

export interface ChapterDraft {
  title: string | null;
  topics: TopicDraft[];
}

export interface SubjectDraft {
  name: string;
  color: string;
  priority: Priority;
  difficulty: Priority;
  chapters: ChapterDraft[];
}

export interface PlanRequest {
  title: string;
  description: string | null;
  planner_type: PlannerType;
  start_date: string;
  end_date: string;
  exam_date: string | null;
  daily_minutes: number;
  study_days: string[];
  start_time: string;
  session_minutes: number;
  break_minutes: number;
  revision_days: number;
  subjects: SubjectDraft[];
}

export interface ParsedSyllabus {
  chapters: ChapterDraft[];
  source: "ai" | "rules";
  warnings: string[];
}

export interface DraftTask {
  scheduled_date: string;
  start_time: string | null;
  duration_minutes: number;
  title: string;
  kind: "study" | "revision" | "mock";
  priority: Priority;
  subject_index: number | null;
}

export interface Issue {
  level: "error" | "warning" | "info";
  message: string;
}

export interface Proposal {
  id: string;
  status: "pending" | "approved" | "discarded";
  planner_id: string | null;
  request: PlanRequest;
  result: {
    tasks: DraftTask[];
    issues: Issue[];
    summary: {
      study_days: number;
      learning_days: number;
      revision_days: number;
      first_day: string | null;
      last_day: string | null;
      total_minutes: number;
      capacity_minutes: number;
      topics_total: number;
      topics_scheduled: number;
    };
  };
  can_approve: boolean;
}

export function useAIStatus() {
  return useQuery({ queryKey: ["ai-status"], queryFn: () => api<{ ai_enabled: boolean; model: string | null }>("/ai/status"), staleTime: 300_000 });
}

export function useParseSyllabus() {
  return useMutation({ mutationFn: (b: { subject: string; text: string }) => api<ParsedSyllabus>("/ai/syllabus/parse", { method: "POST", body: b }) });
}

export function useCreateProposal() {
  return useMutation({ mutationFn: (b: PlanRequest) => api<Proposal>("/plan-proposals", { method: "POST", body: b }) });
}

export function useDiscardProposal() {
  return useMutation({ mutationFn: (id: string) => api<void>(`/plan-proposals/${id}/discard`, { method: "POST" }) });
}

export function useApproveProposal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<{ planner_id: string }>(`/plan-proposals/${id}/approve`, { method: "POST" }),
    onSuccess: () => Promise.all([["planners"], ["tasks"], ["dashboard"]].map((queryKey) => qc.invalidateQueries({ queryKey }))),
  });
}
