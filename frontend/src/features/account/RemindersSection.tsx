import { useQuery } from "@tanstack/react-query";
import { BellRing } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { FormError } from "../../components/ui/Dialog";
import { inputClass } from "../../components/ui/Field";
import { api } from "../../lib/api";
import { disableReminders, enableReminders, useReminderState, type PushConfig } from "../../lib/push";
import type { Me } from "../../lib/types";
import { useUpdateAccount } from "../auth/useAuth";

const LEADS = [0, 5, 10, 15, 30, 60];

export function RemindersSection({ me }: { me: Me }) {
  const config = useQuery({ queryKey: ["push-config"], queryFn: () => api<PushConfig>("/notifications/config"), staleTime: 5 * 60_000 });
  const { state, refresh } = useReminderState();
  const update = useUpdateAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [note, setNote] = useState("");
  const prefs = me.preferences;

  const run = async (fn: () => Promise<unknown>, done = "") => {
    setBusy(true);
    setError(null);
    setNote("");
    try {
      await fn();
      setNote(done);
    } catch (e) {
      setError(e as Error);
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const serverOff = config.data && !config.data.enabled;
  const blocker =
    state === "unsupported" ? "This browser can't show reminders. Try Chrome on Android, or install StudyMate from your browser menu."
    : state === "needs-install" ? "On iPhone and iPad, add StudyMate to your Home Screen first (Share → Add to Home Screen), then open it from there."
    : state === "denied" ? "Notifications are blocked for StudyMate. Allow them in your browser or phone settings, then come back."
    : serverOff ? "Reminders aren't switched on for this server yet. Ask whoever runs StudyMate to set the VAPID keys (see DEPLOY.md)."
    : "";

  return (
    <section className="sm-card space-y-4 bg-surface p-5" aria-labelledby="reminders-h">
      <div className="flex items-center gap-2">
        <BellRing size={18} aria-hidden />
        <h2 id="reminders-h" className="font-display text-lg font-bold">Task reminders</h2>
      </div>
      <p className="text-sm text-muted">Get a notification before each task that has a start time, even when StudyMate is closed. Tasks without a time don't send reminders.</p>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]" checked={prefs.notifications_enabled}
          onChange={(e) => update.mutate({ preferences: { notifications_enabled: e.target.checked } })} />
        <span><b>Remind me about tasks</b><br /><span className="text-muted">Turns reminders on or off for every device you use.</span></span>
      </label>

      <div className="space-y-1.5">
        <label htmlFor="lead" className="block text-sm font-semibold">Remind me</label>
        <select id="lead" className={inputClass + " max-w-xs"} value={prefs.reminder_lead_minutes}
          onChange={(e) => update.mutate({ preferences: { reminder_lead_minutes: +e.target.value } })}>
          {LEADS.map((m) => <option key={m} value={m}>{m === 0 ? "At the start time" : `${m} minutes before`}</option>)}
        </select>
      </div>

      <div className="space-y-2 border-t-[1.5px] border-hairline pt-4">
        <p className="text-sm font-semibold">This device: {state === "on" ? "reminders on ✓" : "reminders off"}</p>
        {blocker && <p role="status" className="rounded-xl border-[1.5px] border-line bg-cream px-3 py-2 text-sm">{blocker}</p>}
        {!blocker && (
          <div className="flex flex-wrap gap-2">
            {state === "on" ? (
              <>
                <Button type="button" variant="ghost" disabled={busy} onClick={() => run(async () => { await api("/notifications/test", { method: "POST" }); }, "Sent. It should arrive in a few seconds.")}>Send a test</Button>
                <Button type="button" variant="ghost" disabled={busy} onClick={() => run(disableReminders, "Reminders are off on this device.")}>Turn off on this device</Button>
              </>
            ) : (
              <Button type="button" disabled={busy || !config.data} onClick={() => config.data && run(() => enableReminders(config.data), "Reminders are on for this device.")}>
                {busy ? "Turning on…" : "Turn on reminders here"}
              </Button>
            )}
          </div>
        )}
        <FormError error={error ?? update.error} />
        {note && <p role="status" className="text-sm text-muted">{note}</p>}
      </div>
    </section>
  );
}
