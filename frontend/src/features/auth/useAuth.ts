import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../lib/api";
import { forgetThisDevice } from "../../lib/push";
import { clearStudentCache } from "../../lib/queryClient";
import type { Me, Preferences, Profile } from "../../lib/types";

export const ME_KEY = ["me"];

export function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: async () => {
      try {
        return await api<Me>("/auth/me");
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
  });
}

export function useAuthAction<B>(path: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: B) => api<Me>(path, { method: "POST", body }),
    onSuccess: async (me) => {
      // Never show one student's cached (possibly offline-saved) data to another.
      const previous = qc.getQueryData<Me | null>(ME_KEY);
      if (!previous || previous.id !== me.id) await clearStudentCache();
      qc.setQueryData(ME_KEY, me);
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await forgetThisDevice(); // while still signed in, so the server forgets this phone too
      await api<void>("/auth/logout", { method: "POST" });
    },
    onSettled: async () => {
      await clearStudentCache();
      qc.setQueryData(ME_KEY, null);
    },
  });
}

export function useUpdateAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ profile, preferences }: { profile?: Partial<Profile>; preferences?: Partial<Preferences> }) => {
      let me: Me | undefined;
      if (preferences) me = await api<Me>("/preferences", { method: "PATCH", body: preferences });
      if (profile) me = await api<Me>("/profile", { method: "PATCH", body: profile });
      return me!;
    },
    onSuccess: (me) => qc.setQueryData(ME_KEY, me),
  });
}
