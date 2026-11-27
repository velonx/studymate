import { onlineManager, useMutationState } from "@tanstack/react-query";
import { CloudOff, RefreshCw } from "lucide-react";
import { useSyncExternalStore } from "react";

/** Tells the student when they're offline and how many changes are waiting to sync. */
export function OfflineBanner() {
  const online = useSyncExternalStore(onlineManager.subscribe.bind(onlineManager), () => onlineManager.isOnline());
  const waiting = useMutationState({ filters: { status: "pending" }, select: (m) => m.state.isPaused }).filter(Boolean).length;

  if (online && !waiting) return null;
  return (
    <div role="status" className="flex items-center gap-2 border-b-[1.5px] border-line bg-sun px-4 py-2 text-sm sm:px-7">
      {online ? <RefreshCw size={16} className="shrink-0 animate-spin" /> : <CloudOff size={16} className="shrink-0" />}
      <span>
        {online
          ? `Syncing ${waiting} change${waiting === 1 ? "" : "s"}…`
          : `You're offline. Showing your saved plan${waiting ? ` · ${waiting} change${waiting === 1 ? "" : "s"} will sync when you reconnect` : ""}. Ticking tasks off still works.`}
      </span>
    </div>
  );
}
