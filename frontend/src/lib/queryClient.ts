import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { QueryClient } from "@tanstack/react-query";
import { api, ApiError } from "./api";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: false, retry: 1, gcTime: 1000 * 60 * 60 * 24 * 7 },
  },
});

/** Task completion is the one change that works offline: it's queued and replayed on reconnect. */
export const COMPLETE_TASK = ["complete-task"] as const;
export type CompleteTaskVars = { id: string; completed: boolean };

// Registered here (not in a component) so a change queued before a reload can still be sent after it.
queryClient.setMutationDefaults(COMPLETE_TASK, {
  mutationFn: ({ id, completed }: CompleteTaskVars) => api<void>(`/tasks/${id}/complete`, { method: "PATCH", body: { completed } }),
  // A network failure marks the app offline, and a retry while offline waits for the
  // connection instead of failing, so the tick is kept rather than rolled back.
  retry: (count, error) => count < 3 && error instanceof ApiError && error.status === 0,
  onSettled: () =>
    Promise.all(["dashboard", "tasks", "planners", "planner", "analytics"].map((r) => queryClient.invalidateQueries({ queryKey: [r] }))),
});

// Only the data a student needs to see their day offline is kept on the device.
const OFFLINE_ROOTS = new Set(["me", "dashboard", "planners", "planner", "tasks"]);

export const persister = createSyncStoragePersister({
  storage: typeof window === "undefined" ? undefined : safeStorage(),
  key: "sm-offline-cache",
  throttleTime: 1000,
});

export const persistOptions = {
  persister,
  maxAge: 1000 * 60 * 60 * 24 * 7,
  // Bump when an API response's shape changes: saved copies from older versions are then
  // discarded instead of being shown to code that expects new fields.
  buster: "v2",
  dehydrateOptions: {
    // Keep the last good data even if a later refresh failed (e.g. while offline):
    // a failed refetch must never wipe the student's saved plan.
    shouldDehydrateQuery: (q: { queryKey: readonly unknown[]; state: { data: unknown } }) =>
      // null = "signed out": never restore that, or a reload would flash the login page.
      q.state.data !== undefined && q.state.data !== null && OFFLINE_ROOTS.has(String(q.queryKey[0])),
  },
};

function safeStorage(): Storage | undefined {
  try {
    const s = window.localStorage;
    s.setItem("sm-probe", "1");
    s.removeItem("sm-probe");
    return s;
  } catch {
    return undefined; // private mode etc.: the app still works, just not offline
  }
}

/** Wipe everything cached for this student (sign-out, or a different student signing in). */
export async function clearStudentCache() {
  queryClient.clear();
  try {
    // The assistant chat lives only in this tab; never show it to the next student.
    Object.keys(sessionStorage).filter((k) => k.startsWith("sm-assistant:")).forEach((k) => sessionStorage.removeItem(k));
  } catch { /* storage unavailable */ }
  await persister.removeClient();
}
