import { useMutation, useQueryClient } from "@tanstack/react-query";
import { COMPLETE_TASK, type CompleteTaskVars } from "../../lib/queryClient";
import type { DashboardSummary, TaskDetail } from "../../lib/types";

type Snapshot = { dashboard?: DashboardSummary; tasks: [readonly unknown[], TaskDetail[] | undefined][] };

/**
 * Tick a task done (or undo it). Updates the screen immediately; when offline the
 * change is queued (and kept across reloads) and sent once the connection returns.
 */
export function useCompleteTask() {
  const qc = useQueryClient();
  return useMutation<void, Error, CompleteTaskVars, Snapshot>({
    mutationKey: COMPLETE_TASK,
    onMutate: async ({ id, completed }) => {
      await Promise.all([qc.cancelQueries({ queryKey: ["dashboard"] }), qc.cancelQueries({ queryKey: ["tasks"] })]);
      const status: TaskDetail["status"] = completed ? "completed" : "pending";
      const dashboard = qc.getQueryData<DashboardSummary>(["dashboard"]);
      const tasks = qc.getQueriesData<TaskDetail[]>({ queryKey: ["tasks"] });
      if (dashboard) {
        const today_tasks = dashboard.today_tasks.map((t) => (t.id === id ? { ...t, status } : t));
        const done = today_tasks.filter((t) => t.status === "completed").length;
        qc.setQueryData<DashboardSummary>(["dashboard"], {
          ...dashboard,
          today_tasks,
          today_completion: today_tasks.length ? Math.round((done * 100) / today_tasks.length) : 0,
        });
      }
      qc.setQueriesData<TaskDetail[]>({ queryKey: ["tasks"] }, (old) => old?.map((t) => (t.id === id ? { ...t, status } : t)));
      return { dashboard, tasks };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.dashboard) qc.setQueryData(["dashboard"], ctx.dashboard);
      ctx?.tasks.forEach(([key, data]) => qc.setQueryData<TaskDetail[]>(key, data));
    },
    // Refreshing afterwards lives in the mutation defaults (lib/queryClient.ts) so it
    // also runs for changes replayed after a reload, when this hook isn't mounted.
  });
}
