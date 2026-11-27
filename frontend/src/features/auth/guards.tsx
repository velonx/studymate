import { useIsRestoring } from "@tanstack/react-query";
import { CloudOff } from "lucide-react";
import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { FullPageSpinner } from "../../components/ui/Spinner";
import { applyAccent, applyTheme } from "../../lib/theme";
import { useMe } from "./useAuth";

/**
 * `me` is undefined until we know (restoring the offline cache, or fetching), null when
 * signed out. Redirecting on undefined would bounce every reload through /login.
 */
function useSession() {
  const query = useMe();
  const restoring = useIsRestoring();
  return {
    me: query.data,
    unknown: restoring || query.data === undefined,
    offline: query.fetchStatus === "paused",
    failed: !restoring && query.data === undefined && query.isError,
    retry: () => query.refetch(),
  };
}

function OfflineNoCache({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="sm-card max-w-sm bg-cream p-6">
        <CloudOff className="mx-auto" />
        <p className="mt-3 font-display text-lg font-bold">{onRetry ? "Can't reach StudyMate" : "You're offline"}</p>
        <p className="mt-1 text-sm text-muted">Connect once to sign in. After that, your plan stays available offline on this device.</p>
        {onRetry && <Button className="mt-4" onClick={onRetry}>Try again</Button>}
      </div>
    </div>
  );
}

export function RequireAuth() {
  const { me, unknown, offline, failed, retry } = useSession();
  const { pathname, search } = useLocation();

  useEffect(() => {
    if (me) {
      applyTheme(me.preferences.theme);
      applyAccent(me.preferences.accent_color);
    }
  }, [me]);

  if (failed) return <OfflineNoCache onRetry={retry} />;
  if (unknown) return offline ? <OfflineNoCache /> : <FullPageSpinner />;
  if (!me) return <Navigate to="/login" replace state={{ from: pathname + search }} />;
  if (!me.profile.onboarding_completed && pathname !== "/onboarding") return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}

export function PublicOnly() {
  const { me, unknown, offline, failed, retry } = useSession();
  const from = (useLocation().state as { from?: string } | null)?.from;
  if (failed) return <OfflineNoCache onRetry={retry} />;
  if (unknown) return offline ? <OfflineNoCache /> : <FullPageSpinner />;
  if (me) {
    if (!me.profile.onboarding_completed) return <Navigate to="/onboarding" replace />;
    // Only follow in-app paths back after sign-in, never an external URL.
    return <Navigate to={from?.startsWith("/") && !from.startsWith("//") ? from : "/dashboard"} replace />;
  }
  return <Outlet />;
}
