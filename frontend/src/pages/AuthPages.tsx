import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Field } from "../components/ui/Field";
import { Logo } from "../components/ui/Logo";
import { Credit } from "../components/ui/Credit";
import { Mascot } from "../components/ui/Mascot";
import { GoogleButton } from "../features/auth/GoogleButton";
import { useAuthAction } from "../features/auth/useAuth";
import { api } from "../lib/api";
import type { Me } from "../lib/types";

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-sun p-12 lg:flex" style={{ borderRight: "2px dashed var(--line)" }}>
        <Logo />
        <div>
          <Mascot size={120} />
          <h2 className="mt-6 max-w-md font-display text-4xl font-extrabold leading-tight">Plan less. Learn better.</h2>
          <p className="mt-3 max-w-md text-ink/80">Turn your syllabus into small daily wins — and watch your streak grow.</p>
        </div>
        <div className="space-y-1.5 text-sm text-ink/70">
          <p>Private by default. Your study data is only ever visible to you.</p>
          <Credit className="text-xs" />
        </div>
      </section>
      <section className="flex items-center justify-center bg-surface px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden"><Logo /></div>
          <h1 className="font-display text-3xl font-bold">{title}</h1>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>
          {children}
        </div>
      </section>
    </div>
  );
}

function useAfterAuth() {
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  return (me: Me) => navigate(me.profile.onboarding_completed ? from ?? "/dashboard" : "/onboarding", { replace: true });
}

type SignupExtras = { accept_terms?: boolean; invite_code?: string };

function useGoogle(onDone: (me: Me) => void, extras: SignupExtras = {}) {
  const google = useAuthAction<{ credential: string } & SignupExtras>("/auth/google");
  const handle = (credential: string) => google.mutate({ credential, ...extras }, { onSuccess: onDone });
  return { handle, error: google.error };
}

const useAuthConfig = () =>
  useQuery({ queryKey: ["auth-config"], queryFn: () => api<{ invite_required: boolean; google_enabled: boolean }>("/auth/config"), staleTime: 300_000 });

function ErrorNote({ error }: { error: Error | null }) {
  if (!error) return null;
  return <p role="alert" className="rounded-xl border-[1.5px] border-line bg-rose px-3 py-2 text-sm">{error.message}</p>;
}

export function LoginPage() {
  const login = useAuthAction<{ email: string; password: string }>("/auth/login");
  const done = useAfterAuth();
  const google = useGoogle(done);
  const [form, setForm] = useState({ email: "", password: "" });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    login.mutate(form, { onSuccess: done });
  };

  return (
    <AuthShell title="Welcome back!" subtitle="Log in to pick up where you left off.">
      <form onSubmit={submit} className="mt-8 space-y-4">
        <ErrorNote error={login.error ?? google.error} />
        <Field label="Email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Field label="Password" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <Button type="submit" className="w-full" disabled={login.isPending}>{login.isPending ? "Logging in…" : "Log in"}</Button>
      </form>
      <GoogleButton onCredential={google.handle} />
      <p className="mt-6 text-center text-sm text-muted">
        New to StudyMate? <Link to="/register" className="font-semibold text-accent-strong underline-offset-2 hover:underline">Create an account</Link>
      </p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const register = useAuthAction<{ full_name: string; email: string; password: string } & SignupExtras>("/auth/register");
  const done = useAfterAuth();
  const { data: config } = useAuthConfig();
  const [form, setForm] = useState({ full_name: "", email: "", password: "", invite_code: "", accept_terms: false });
  const google = useGoogle(done, { accept_terms: form.accept_terms, invite_code: form.invite_code || undefined });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    register.mutate({ ...form, invite_code: form.invite_code.trim() || undefined }, { onSuccess: done });
  };

  return (
    <AuthShell title="Create your account" subtitle={config?.invite_required ? "StudyMate is in private beta. You'll need an invite code." : "Free forever for core study tracking."}>
      <form onSubmit={submit} className="mt-8 space-y-4">
        <ErrorNote error={register.error ?? google.error} />
        {config?.invite_required && (
          <Field label="Invite code" required autoComplete="off" value={form.invite_code} onChange={(e) => setForm({ ...form, invite_code: e.target.value })} />
        )}
        <Field label="Full name" autoComplete="name" required minLength={2} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
        <Field label="Email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Field label="Password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters." value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" required checked={form.accept_terms} onChange={(e) => setForm({ ...form, accept_terms: e.target.checked })}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]" />
          <span>
            I agree to the <Link to="/privacy" target="_blank" className="font-semibold underline">privacy notice and terms</Link>, and I'm 13 or older
            (or a parent or guardian has agreed for me).
          </span>
        </label>
        <Button type="submit" className="w-full" disabled={register.isPending}>{register.isPending ? "Creating account…" : "Create account"}</Button>
      </form>
      <GoogleButton onCredential={google.handle} />
      {config?.google_enabled && !form.accept_terms && <p className="mt-2 text-center text-xs text-muted">Tick the box above before signing up with Google.</p>}
      <p className="mt-6 text-center text-sm text-muted">
        Already have an account? <Link to="/login" className="font-semibold text-accent-strong underline-offset-2 hover:underline">Log in</Link>
      </p>
    </AuthShell>
  );
}
