import { useState, type FormEvent } from "react";
import { Button } from "../components/ui/Button";
import { Field } from "../components/ui/Field";
import { DataSection } from "../features/account/DataSection";
import { RemindersSection } from "../features/account/RemindersSection";
import { SecuritySection } from "../features/account/SecuritySection";
import { useMe, useUpdateAccount } from "../features/auth/useAuth";

export function SettingsPage() {
  const { data: me } = useMe();
  const update = useUpdateAccount();
  const [form, setForm] = useState({
    full_name: me?.profile.full_name ?? "",
    course: me?.profile.course ?? "",
    semester: me?.profile.semester ?? "",
    institution: me?.profile.institution ?? "",
    learning_goal: me?.profile.learning_goal ?? "",
    daily_study_target: me?.preferences.daily_study_target ?? 120,
  });
  const [saved, setSaved] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const { daily_study_target, ...profile } = form;
    update.mutate({ profile, preferences: { daily_study_target } }, { onSuccess: () => setSaved(true) });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6 sm:px-7">
    <form onSubmit={submit} className="space-y-6" onChange={() => setSaved(false)}>
      <section className="sm-card space-y-4 bg-surface p-5">
        <h2 className="font-display text-lg font-bold">Profile</h2>
        <p className="text-sm text-muted">Signed in as <b className="text-ink">{me?.email}</b> ({me?.auth_provider === "google" ? "Google" : "email"})</p>
        <Field label="Full name" value={form.full_name} minLength={2} required onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Course / class" value={form.course} onChange={(e) => setForm({ ...form, course: e.target.value })} />
          <Field label="Semester / year" value={form.semester} onChange={(e) => setForm({ ...form, semester: e.target.value })} />
        </div>
        <Field label="Institution" value={form.institution} onChange={(e) => setForm({ ...form, institution: e.target.value })} />
        <Field label="Learning goal" value={form.learning_goal} onChange={(e) => setForm({ ...form, learning_goal: e.target.value })} />
      </section>
      <section className="sm-card space-y-4 bg-surface p-5">
        <h2 className="font-display text-lg font-bold">Study preferences</h2>
        <Field label="Daily study target (minutes)" type="number" min={15} max={960} step={15} value={form.daily_study_target}
          onChange={(e) => setForm({ ...form, daily_study_target: +e.target.value })} />
      </section>
      {update.error && <p role="alert" className="rounded-xl border-[1.5px] border-line bg-rose px-3 py-2 text-sm">{update.error.message}</p>}
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={update.isPending}>{update.isPending ? "Saving…" : "Save changes"}</Button>
        {saved && <span className="text-sm text-muted" role="status">Saved ✓</span>}
      </div>
    </form>
    {me && <RemindersSection me={me} />}
    <DataSection />
    {me && <SecuritySection me={me} />}
    </div>
  );
}
