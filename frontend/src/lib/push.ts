import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

export type PushConfig = { enabled: boolean; public_key: string | null };

export type ReminderState =
  | "unsupported" // browser can't show notifications
  | "needs-install" // iPhone/iPad: only works once added to the Home Screen
  | "denied" // the student blocked notifications in the browser
  | "off" // allowed or not asked yet, this device isn't registered
  | "on";

const supported = () => "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function currentSubscription() {
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function enableReminders(config: PushConfig): Promise<void> {
  if (!supported() || !config.public_key) throw new Error("Reminders aren't available on this device.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked. Allow them for StudyMate in your browser or phone settings, then try again.");
  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(config.public_key) }));
  await api("/notifications/subscribe", { method: "POST", body: sub.toJSON() });
}

export async function disableReminders(): Promise<void> {
  const sub = supported() ? await currentSubscription() : null;
  if (!sub) return;
  await api("/notifications/unsubscribe", { method: "POST", body: { endpoint: sub.endpoint } }).catch(() => undefined);
  await sub.unsubscribe();
}

/** On a shared phone the next student must not receive this student's reminders. */
export async function forgetThisDevice(): Promise<void> {
  try {
    await disableReminders();
  } catch {
    /* signing out must never fail because of this */
  }
}

export function useReminderState() {
  const [state, setState] = useState<ReminderState | null>(null);
  const refresh = useCallback(async () => {
    if (!supported()) {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      return setState(ios ? "needs-install" : "unsupported");
    }
    if (Notification.permission === "denied") return setState("denied");
    setState((await currentSubscription()) ? "on" : "off");
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  return { state, refresh };
}
