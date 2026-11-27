import { useQueryClient } from "@tanstack/react-query";
import { LogOut, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog, Dialog, FormError } from "../../components/ui/Dialog";
import { Field } from "../../components/ui/Field";
import { api } from "../../lib/api";
import { clearStudentCache } from "../../lib/queryClient";
import type { Me } from "../../lib/types";
import { ME_KEY } from "../auth/useAuth";

export function SecuritySection({ me }: { me: Me }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [confirmAll, setConfirmAll] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const passwordAccount = me.auth_provider === "email";

  const leave = async () => {
    await clearStudentCache();
    qc.setQueryData(ME_KEY, null);
  };

  const signOutEverywhere = async () => {
    setBusy(true);
    try {
      await api("/auth/logout-all", { method: "POST" });
      await leave();
      navigate("/login", { replace: true });
    } catch (e) {
      setError(e as Error);
      setBusy(false);
    }
  };

  const deleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/account", { method: "DELETE", body: passwordAccount ? { password: secret } : { confirm_email: secret } });
      await leave();
      navigate("/", { replace: true });
    } catch (err) {
      setError(err as Error);
      setBusy(false);
    }
  };

  return (
    <section className="sm-card space-y-4 bg-surface p-5">
      <h2 className="font-display text-lg font-bold">Security</h2>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-md">
          <p className="font-semibold">Sign out of all devices</p>
          <p className="text-sm text-muted">Use this if you signed in on a shared computer or lost a phone. Every session ends, including this one.</p>
        </div>
        <Button type="button" variant="outline" onClick={() => setConfirmAll(true)}><LogOut size={16} /> Sign out everywhere</Button>
      </div>
      <hr className="border-hairline" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-md">
          <p className="font-semibold">Delete account</p>
          <p className="text-sm text-muted">Permanently deletes your account and everything you've created. Download your data first if you want a copy.</p>
        </div>
        <Button type="button" variant="danger" onClick={() => { setError(null); setSecret(""); setDeleting(true); }}><Trash2 size={16} /> Delete account</Button>
      </div>

      <ConfirmDialog open={confirmAll} onClose={() => setConfirmAll(false)} busy={busy} confirmLabel="Sign out everywhere"
        title="Sign out of all devices?" body="You'll need to sign in again on every device, including this one." onConfirm={signOutEverywhere} />

      <Dialog open={deleting} onClose={() => setDeleting(false)} title="Delete your account?" size="sm">
        <form onSubmit={deleteAccount} className="space-y-4">
          <p className="text-sm text-muted">This can't be undone. Your planners, tasks, notes, mistakes and reviews will be permanently deleted.</p>
          {passwordAccount ? (
            <Field label="Your password" type="password" autoComplete="current-password" required data-autofocus value={secret} onChange={(e) => setSecret(e.target.value)} />
          ) : (
            <Field label={`Type your email (${me.email}) to confirm`} type="email" required data-autofocus value={secret} onChange={(e) => setSecret(e.target.value)} />
          )}
          <FormError error={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleting(false)}>Cancel</Button>
            <Button type="submit" variant="danger" disabled={busy || !secret}>{busy ? "Deleting…" : "Delete forever"}</Button>
          </div>
        </form>
      </Dialog>
    </section>
  );
}
