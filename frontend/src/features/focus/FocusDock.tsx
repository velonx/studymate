import { Pause, Timer } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { useActiveFocus } from "./api";
import { fmtClock, playChime, useFocusClock } from "./clock";

/**
 * Lives in the app shell so a running session is never lost when you open another page:
 * a small floating timer, the time in the tab title, and a chime + notification when a countdown ends.
 */
export function FocusDock() {
  const { data: s } = useActiveFocus();
  const seconds = useFocusClock(s);
  const { pathname } = useLocation();
  const rang = useRef<string | null>(null);
  const target = s?.mode === "countdown" && s.planned_minutes ? s.planned_minutes * 60 : null;
  const left = target === null ? null : target - seconds;

  useEffect(() => {
    if (!s) return;
    const base = document.title;
    document.title = `${s.status === "paused" ? "⏸" : "⏱"} ${fmtClock(left !== null ? Math.max(0, left) : seconds)} · StudyMate`;
    return () => { document.title = base; };
  }, [s?.id, s?.status, seconds, left]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!s || s.status !== "running" || left === null) return;
    if (left > 0) { rang.current = null; return; }
    if (rang.current === s.id) return;
    // Only ring if we watched it reach zero, not when reopening a long-finished countdown.
    const justEnded = left > -3;
    rang.current = s.id;
    if (!justEnded) return;
    playChime();
    try {
      if ("Notification" in window && Notification.permission === "granted") new Notification("Focus time is up 🎉", { body: s.label ? `Nice work on ${s.label}. Take a break!` : "Nice work. Take a break!", tag: "focus-end" });
    } catch { /* notifications unavailable */ }
  }, [s?.id, s?.status, left]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s || pathname.startsWith("/focus")) return null;
  const over = left !== null && left < 0;
  return (
    <Link to="/focus" aria-label={`Focus session ${s.status}. Open the timer.`}
      className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-3 z-30 flex items-center gap-2 rounded-full border-[1.5px] border-line bg-sun px-4 py-2.5 text-sm font-semibold shadow-[0_3px_0_var(--line)] hover:brightness-95 lg:bottom-6 lg:right-6">
      {s.status === "paused" ? <Pause size={16} aria-hidden /> : <Timer size={16} aria-hidden />}
      <span className="tabular-nums">{over ? `+${fmtClock(-left!)}` : fmtClock(left !== null ? left : seconds)}</span>
      <span className="hidden max-w-[10rem] truncate text-xs font-normal sm:inline">{s.label ?? (s.mode === "countdown" ? "Focus" : "Stopwatch")}</span>
    </Link>
  );
}
