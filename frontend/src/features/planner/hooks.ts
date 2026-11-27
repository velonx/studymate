import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import type { Chapter, PlannerDetail, PlannerSummary, PlannerWeek, RoutineBlock, Subject, TaskDetail, Topic } from "../../lib/types";

export const keys = {
  planners: ["planners"] as const,
  planner: (id: string) => ["planner", id] as const,
  tasks: (start: string, end: string, plannerId?: string) => ["tasks", start, end, plannerId ?? "all"] as const,
};

export function usePlanners() {
  return useQuery({ queryKey: keys.planners, queryFn: () => api<PlannerSummary[]>("/planners") });
}

export function usePlanner(id: string | undefined) {
  return useQuery({ queryKey: keys.planner(id ?? ""), queryFn: () => api<PlannerDetail>(`/planners/${id}`), enabled: !!id });
}

export function useTasks(start: string, end: string, plannerId?: string) {
  const qs = new URLSearchParams({ start, end, ...(plannerId ? { planner_id: plannerId } : {}) });
  return useQuery({ queryKey: keys.tasks(start, end, plannerId), queryFn: () => api<TaskDetail[]>(`/tasks?${qs}`) });
}

/** Anything that changes planner content can move dashboard numbers too, so refresh broadly. */
function useInvalidate() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      [["planners"], ["planner"], ["tasks"], ["dashboard"]].map((queryKey) => qc.invalidateQueries({ queryKey })),
    );
}

type Method = "POST" | "PATCH" | "PUT" | "DELETE";

/** A mutation for `method path` that refreshes planner-related data afterwards. */
export function usePlannerMutation<B = unknown, R = unknown>(method: Method, path: (b: B) => string, body?: (b: B) => unknown) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (b: B) => api<R>(path(b), { method, body: body ? body(b) : method === "DELETE" ? undefined : b }),
    onSuccess: invalidate,
  });
}

type WithId<T> = { id: string } & Partial<T>;
const withoutId = <T extends { id: string }>({ id: _id, ...rest }: T) => rest;

export const useCreatePlanner = () => usePlannerMutation<Partial<PlannerSummary>, PlannerDetail>("POST", () => "/planners");
export const useUpdatePlanner = (id: string) => usePlannerMutation<Partial<PlannerSummary>, PlannerDetail>("PATCH", () => `/planners/${id}`);
export function useDeletePlanner(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>(`/planners/${id}`, { method: "DELETE" }),
    // Refresh everything except the deleted planner itself, which would refetch into a 404
    // while its page is still mounted; its cache entry is garbage-collected once unused.
    onSuccess: () =>
      qc.invalidateQueries({
        predicate: ({ queryKey: [root, key] }) =>
          ["planners", "planner", "tasks", "dashboard"].includes(root as string) && !(root === "planner" && key === id),
      }),
  });
}

export const useCreateSubject = (plannerId: string) => usePlannerMutation<Partial<Subject>, Subject>("POST", () => `/planners/${plannerId}/subjects`);
export const useUpdateSubject = () => usePlannerMutation<WithId<Subject>, Subject>("PATCH", (b) => `/subjects/${b.id}`, withoutId);
export const useDeleteSubject = () => usePlannerMutation<string>("DELETE", (id) => `/subjects/${id}`);

export const useCreateChapter = () =>
  usePlannerMutation<{ subjectId: string; title: string }, Chapter>("POST", (b) => `/subjects/${b.subjectId}/chapters`, (b) => ({ title: b.title }));
export const useUpdateChapter = () => usePlannerMutation<WithId<Chapter>, Chapter>("PATCH", (b) => `/chapters/${b.id}`, withoutId);
export const useDeleteChapter = () => usePlannerMutation<string>("DELETE", (id) => `/chapters/${id}`);

export const useCreateTopic = () =>
  usePlannerMutation<{ subjectId: string; title: string; chapterId?: string | null }, Topic>(
    "POST",
    (b) => `/subjects/${b.subjectId}/topics`,
    (b) => ({ title: b.title, chapter_id: b.chapterId ?? null }),
  );
export const useUpdateTopic = () => usePlannerMutation<WithId<Topic>, Topic>("PATCH", (b) => `/topics/${b.id}`, withoutId);
export const useDeleteTopic = () => usePlannerMutation<string>("DELETE", (id) => `/topics/${id}`);
export const useReorderTopics = () =>
  usePlannerMutation<{ subjectId: string; ids: string[] }, Topic[]>("PUT", (b) => `/subjects/${b.subjectId}/topics/order`, (b) => ({ topic_ids: b.ids }));

export type TaskInput = {
  planner_id: string;
  subject_id: string | null;
  topic_id: string | null;
  title: string;
  description: string | null;
  scheduled_date: string;
  start_time: string | null;
  duration_minutes: number;
  priority: string;
};

export const useCreateTask = () => usePlannerMutation<TaskInput, TaskDetail>("POST", () => "/tasks");
export const useUpdateTask = () => usePlannerMutation<WithId<TaskInput & Pick<TaskDetail, "status">>, TaskDetail>("PATCH", (b) => `/tasks/${b.id}`, withoutId);
export const useDeleteTask = () => usePlannerMutation<string>("DELETE", (id) => `/tasks/${id}`);

// ── Roadmap (whole-planner view), week goals, reset, templates, routine ──

export const usePlannerTasks = (plannerId: string) =>
  // Under the ["tasks"] root so ticking a task (useCompleteTask) updates this list too.
  useQuery({ queryKey: ["tasks", "planner", plannerId], queryFn: () => api<TaskDetail[]>(`/planners/${plannerId}/tasks`) });

export const useSaveWeek = (plannerId: string) =>
  usePlannerMutation<{ week_number: number; title: string; goal: string }, PlannerWeek>(
    "PUT", (b) => `/planners/${plannerId}/weeks/${b.week_number}`, ({ title, goal }) => ({ title, goal }),
  );

export const useResetProgress = (plannerId: string) =>
  usePlannerMutation<{ tasks: boolean; topics: boolean }, { tasks_reset: number; topics_reset: number }>("POST", () => `/planners/${plannerId}/reset-progress`);

export type PlannerTemplate = {
  id: string;
  source: "starter" | "mine";
  title: string;
  description: string;
  weeks: number;
  subjects: string[];
  topics: number;
  tasks: number;
  has_routine: boolean;
  created_at: string | null;
};

const TEMPLATES_KEY = ["planner-templates"];

export const useTemplates = () => useQuery({ queryKey: TEMPLATES_KEY, queryFn: () => api<PlannerTemplate[]>("/planner-templates") });

const templatePath = (t: Pick<PlannerTemplate, "id" | "source">) =>
  t.source === "starter" ? `/planner-templates/starter/${t.id}` : `/my-templates/${t.id}`;

export function useApplyTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ template, ...body }: { template: PlannerTemplate; start_date: string; exam_date: string | null; include_routine: boolean }) =>
      api<{ planner_id: string; routine_added: boolean }>(`${templatePath(template)}/apply`, { method: "POST", body }),
    onSuccess: () => Promise.all([["planners"], ["tasks"], ["dashboard"], ["routine"]].map((queryKey) => qc.invalidateQueries({ queryKey }))),
  });
}

function useTemplateMutation<B, R = PlannerTemplate>(fn: (b: B) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: TEMPLATES_KEY }) });
}

export const useSaveAsTemplate = (plannerId: string) =>
  useTemplateMutation((body: { title: string; description: string; include_routine: boolean }) =>
    api<PlannerTemplate>(`/planners/${plannerId}/save-as-template`, { method: "POST", body }));

export const useRenameTemplate = () =>
  useTemplateMutation(({ id, ...body }: { id: string; title: string; description: string }) =>
    api<PlannerTemplate>(`/my-templates/${id}`, { method: "PATCH", body }));

export const useDeleteTemplate = () => useTemplateMutation((id: string) => api<void>(`/my-templates/${id}`, { method: "DELETE" }));

export const useImportTemplate = () =>
  useTemplateMutation((file: unknown) => api<PlannerTemplate>("/my-templates/import", { method: "POST", body: file }));

/** Save one of my templates as a .json file to share. */
export async function downloadTemplate(t: PlannerTemplate) {
  const data = await api<unknown>(`/my-templates/${t.id}`);
  const slug = t.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "template";
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: `${slug}.studymate-template.json` }).click();
  URL.revokeObjectURL(url);
}

export const useRoutine = () => useQuery({ queryKey: ["routine"], queryFn: () => api<RoutineBlock[]>("/routine") });

export function useRoutineMutation<B>(method: Method, path: (b: B) => string, body?: (b: B) => unknown) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: B) => api<unknown>(path(b), { method, body: body ? body(b) : method === "DELETE" ? undefined : b }),
    onSuccess: () => Promise.all([["routine"], ["dashboard"]].map((queryKey) => qc.invalidateQueries({ queryKey }))),
  });
}
