import { onlineManager } from "@tanstack/react-query";

// The browser's own online flag stays true on Wi-Fi without internet, or when the
// server is unreachable. When a request can't reach us at all we treat the app as
// offline (so ticks are queued, not lost) and poll the health check until it answers.
let probing: number | undefined;

export function markOffline() {
  if (!onlineManager.isOnline()) return;
  onlineManager.setOnline(false);
  window.clearInterval(probing);
  probing = window.setInterval(async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (res.ok) {
        window.clearInterval(probing);
        onlineManager.setOnline(true);
      }
    } catch {
      /* still unreachable */
    }
  }, 10_000);
}
