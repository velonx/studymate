import { useEffect, useMemo, useState } from "react";
import type { FocusSession } from "./api";

export const pad = (n: number) => String(n).padStart(2, "0");

/** 1:05:09 or 05:09 */
export function fmtClock(total: number): string {
  const s = Math.max(0, Math.floor(total));
  const h = Math.floor(s / 3600);
  return `${h ? `${h}:` : ""}${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** "1h 05m", "24m", "45s": for totals. */
export function fmtDuration(total: number): string {
  const s = Math.max(0, Math.round(total));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${pad(m % 60)}m`;
}

/**
 * Seconds elapsed on a session. The server holds the real clock: we only extend `base_seconds` by the time
 * since `resumed_at`, corrected for any difference between this device's clock and the server's.
 */
export function useFocusClock(s: FocusSession | null | undefined): number {
  const [, tick] = useState(0);
  const offset = useMemo(() => (s ? Date.parse(s.server_now) - Date.now() : 0), [s?.server_now]); // eslint-disable-line react-hooks/exhaustive-deps
  const running = s?.status === "running";

  useEffect(() => {
    if (!running) return;
    const redraw = () => tick((n) => n + 1);
    const id = window.setInterval(redraw, 250);
    document.addEventListener("visibilitychange", redraw); // a background tab's timers are throttled: catch up at once
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", redraw); };
  }, [running]);

  if (!s) return 0;
  if (!running || !s.resumed_at) return s.base_seconds;
  return s.base_seconds + Math.max(0, Math.floor((Date.now() + offset - Date.parse(s.resumed_at)) / 1000));
}

// A short two-note chime. The AudioContext is created on the Start click, because browsers only allow sound after a gesture.
let audio: AudioContext | null = null;
export function unlockAudio() {
  try {
    audio ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    void audio.resume();
  } catch { /* no sound available */ }
}
export function playChime() {
  if (!audio) return;
  try {
    [660, 880].forEach((freq, i) => {
      const osc = audio!.createOscillator();
      const gain = audio!.createGain();
      const t = audio!.currentTime + i * 0.28;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(gain).connect(audio!.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  } catch { /* ignore */ }
}

/** Keep the screen awake while a session is running (where the browser supports it). */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    if (!on || !nav.wakeLock) return;
    let lock: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    const grab = () => nav.wakeLock!.request("screen").then((l) => { if (cancelled) void l.release(); else lock = l; }).catch(() => undefined);
    void grab();
    const again = () => { if (document.visibilityState === "visible") void grab(); }; // the lock is dropped when the tab is hidden
    document.addEventListener("visibilitychange", again);
    return () => { cancelled = true; document.removeEventListener("visibilitychange", again); void lock?.release(); };
  }, [on]);
}
