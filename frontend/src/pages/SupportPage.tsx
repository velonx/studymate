import clsx from "clsx";
import { Bug, Lightbulb, MessageCircle, type LucideIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { FormError } from "../components/ui/Dialog";
import { inputClass } from "../components/ui/Field";
import { api } from "../lib/api";

type Kind = "bug" | "idea" | "other";
const KINDS: { value: Kind; label: string; icon: LucideIcon }[] = [
  { value: "bug", label: "Something's broken", icon: Bug },
  { value: "idea", label: "An idea", icon: Lightbulb },
  { value: "other", label: "Something else", icon: MessageCircle },
];

const FAQ: [string, string][] = [
  ["How do I make a plan quickly?", "Study Planner → Generate a plan. Paste your syllabus, answer a few questions and review the timetable before it's saved."],
  ["Does it work offline?", "Yes, once you've opened it online. Your plan stays readable and tasks you tick off sync when you reconnect. Install it from your browser's menu for the best experience."],
  ["I missed some tasks. What now?", "Open the Calendar, click a missed task and move it to another day. Your Weekly Review also lists what wasn't done."],
  ["Can I move my data to another account?", "Settings → Your data: download it, then import the file into the other account. Importing only adds copies."],
  ["How do I delete my account?", "Settings → Security → Delete account. It permanently removes your data."],
];

export function SupportPage() {
  const from = (useLocation().state as { from?: string } | null)?.from;
  const [kind, setKind] = useState<Kind>("bug");
  const [message, setMessage] = useState("");
  const [contactOk, setContactOk] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/feedback", { method: "POST", body: { kind, message: message.trim(), page: from ?? null, contact_ok: contactOk } });
      setSent(true);
      setMessage("");
    } catch (err) {
      setError(err as Error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-7 xl:grid-cols-[1fr_22rem]">
      <section className="sm-card space-y-4 bg-surface p-5">
        <div>
          <h2 className="font-display text-xl font-bold">Send feedback</h2>
          <p className="text-sm text-muted">StudyMate is in beta. Every message is read and shapes what we build next.</p>
        </div>
        {sent ? (
          <div className="space-y-3 rounded-2xl border-[1.5px] border-line bg-[#d9f5e6] p-4 text-[#1e1e1e]" role="status">
            <p className="font-semibold">Thank you! We've got it.</p>
            <Button variant="outline" size="sm" onClick={() => setSent(false)}>Send another</Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <fieldset>
              <legend className="text-sm font-semibold">What's it about?</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {KINDS.map((k) => (
                  <button key={k.value} type="button" aria-pressed={kind === k.value} onClick={() => setKind(k.value)}
                    className={clsx("flex min-h-10 items-center gap-2 rounded-full border-[1.5px] border-line px-4 text-sm", kind === k.value ? "bg-sun font-semibold" : "bg-surface hover:bg-panel")}>
                    <k.icon size={15} /> {k.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="space-y-1.5">
              <label htmlFor="fb-message" className="block text-sm font-semibold">Tell us more</label>
              <textarea id="fb-message" rows={5} required minLength={3} maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)}
                placeholder={kind === "bug" ? "What did you do, what happened, and what did you expect?" : "What would make StudyMate more useful for you?"}
                className={clsx(inputClass, "h-auto py-2.5 leading-relaxed")} />
            </div>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={contactOk} onChange={(e) => setContactOk(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]" />
              <span>It's OK to email me about this.</span>
            </label>
            <FormError error={error} />
            <Button type="submit" disabled={busy || message.trim().length < 3}>{busy ? "Sending…" : "Send feedback"}</Button>
          </form>
        )}
      </section>

      <aside className="space-y-4">
        <section className="sm-card bg-cream p-5">
          <h2 className="font-display text-lg font-bold">Quick answers</h2>
          <div className="mt-3 space-y-2">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group rounded-xl border-[1.5px] border-hairline bg-surface px-3 py-2 open:border-line">
                <summary className="flex min-h-8 cursor-pointer items-center text-sm font-semibold">{q}</summary>
                <p className="mt-1 text-sm text-muted">{a}</p>
              </details>
            ))}
          </div>
        </section>
        <p className="px-1 text-sm text-muted">Read our <Link to="/privacy" className="font-semibold underline">privacy notice & terms</Link>.</p>
      </aside>
    </div>
  );
}
