import clsx from "clsx";
import { Check, Eye, Pencil, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Button } from "../components/ui/Button";
import { ConfirmDialog, Dialog, FormError } from "../components/ui/Dialog";
import { Field, inputClass } from "../components/ui/Field";
import { Mascot } from "../components/ui/Mascot";
import { useDeleteMistake, useMistakes, useReviewMistake, useSaveMistake, type Links, type Mistake, type MistakeStatus } from "../features/learning/api";
import { LinkBadge, LinkPicker } from "../features/learning/LinkPicker";

const STATUS: Record<MistakeStatus, { label: string; className: string }> = {
  new: { label: "New", className: "bg-rose" },
  reviewing: { label: "Reviewing", className: "bg-sun" },
  mastered: { label: "Mastered", className: "bg-[#d9f5e6] text-[#1e1e1e]" },
};

type Draft = { id?: string; question: string; my_answer: string; correct_explanation: string; source: string } & Links;

function TextArea({ label, value, onChange, rows = 3, placeholder, required }: { label: string; value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; required?: boolean }) {
  const id = `m-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold">{label}</label>
      <textarea id={id} rows={rows} value={value} required={required} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
        className={clsx(inputClass, "h-auto py-2.5 leading-relaxed")} />
    </div>
  );
}

function MistakeForm({ initial, onDone }: { initial: Draft; onDone: () => void }) {
  const [d, setD] = useState(initial);
  const save = useSaveMistake();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate(
      { ...d, question: d.question.trim(), my_answer: d.my_answer.trim() || null, source: d.source.trim() || null },
      { onSuccess: onDone },
    );
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <TextArea label="Question or problem" required value={d.question} onChange={(question) => setD({ ...d, question })} placeholder="What were you asked?" />
      <TextArea label="Your answer (optional)" rows={2} value={d.my_answer} onChange={(my_answer) => setD({ ...d, my_answer })} placeholder="What you wrote, so you can spot the pattern later" />
      <TextArea label="Correct answer & why" rows={4} value={d.correct_explanation} onChange={(correct_explanation) => setD({ ...d, correct_explanation })} placeholder="The right answer and the idea you missed" />
      <Field label="Source (optional)" value={d.source} maxLength={120} placeholder="e.g. Mock test 2, Q14" onChange={(e) => setD({ ...d, source: e.target.value })} />
      <LinkPicker value={d} onChange={(links) => setD({ ...d, ...links })} />
      <FormError error={save.error} />
      <div className="flex justify-end"><Button type="submit" disabled={save.isPending || !d.question.trim()}>{save.isPending ? "Saving…" : d.id ? "Save changes" : "Add to notebook"}</Button></div>
    </form>
  );
}

function MistakeCard({ m, onEdit }: { m: Mistake; onEdit: () => void }) {
  const [revealed, setRevealed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const review = useReviewMistake();
  const remove = useDeleteMistake();
  const s = STATUS[m.review_status];

  return (
    <article className="sm-card flex flex-col gap-3 bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className={clsx("rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold", s.className)}>{s.label}</span>
        <LinkBadge {...m} />
        {m.source && <span className="text-[11px] text-muted">{m.source}</span>}
        <div className="ml-auto flex">
          <button type="button" onClick={onEdit} aria-label="Edit mistake" className="grid h-8 w-8 place-items-center rounded-full hover:bg-panel"><Pencil size={14} /></button>
          <button type="button" onClick={() => setDeleting(true)} aria-label="Delete mistake" className="grid h-8 w-8 place-items-center rounded-full hover:bg-panel"><Trash2 size={14} /></button>
        </div>
      </div>
      <p className="whitespace-pre-wrap font-semibold [overflow-wrap:anywhere]">{m.question}</p>
      {m.my_answer && (
        <p className="whitespace-pre-wrap rounded-xl bg-rose/60 px-3 py-2 text-sm [overflow-wrap:anywhere]"><span className="font-semibold">You answered:</span> {m.my_answer}</p>
      )}
      {revealed ? (
        <p className="whitespace-pre-wrap rounded-xl bg-[#d9f5e6] px-3 py-2 text-sm text-[#1e1e1e] [overflow-wrap:anywhere]">
          <span className="font-semibold">Correct:</span> {m.correct_explanation || "No explanation written yet. Edit to add one."}
        </p>
      ) : (
        <button type="button" onClick={() => setRevealed(true)} className="flex h-10 items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-line/60 text-sm font-semibold text-muted hover:bg-panel hover:text-ink">
          <Eye size={15} /> Try to recall it, then show the answer
        </button>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        <span className="text-[11px] text-muted">
          {m.review_count ? `Reviewed ${m.review_count}×` : "Not reviewed yet"}
        </span>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="outline" disabled={review.isPending} onClick={() => review.mutate({ id: m.id, got_it_right: false }, { onSuccess: () => setRevealed(false) })}>
            <X size={14} /> Still wrong
          </Button>
          <Button size="sm" disabled={review.isPending} onClick={() => review.mutate({ id: m.id, got_it_right: true }, { onSuccess: () => setRevealed(false) })}>
            <Check size={14} /> Got it right
          </Button>
        </div>
      </div>
      <ConfirmDialog open={deleting} onClose={() => setDeleting(false)} busy={remove.isPending} title="Delete this mistake?"
        body="It will be removed from your notebook permanently." onConfirm={() => remove.mutate(m.id)} />
    </article>
  );
}

const blank = (): Draft => ({ question: "", my_answer: "", correct_explanation: "", source: "", planner_id: null, subject_id: null, topic_id: null });

export function MistakesPage() {
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<MistakeStatus | "open" | "all">("open");
  const [editing, setEditing] = useState<Draft | null>(null);
  const { data: all, isLoading } = useMistakes({ q: useDeferredValue(q.trim()) });

  const counts = { open: 0, new: 0, reviewing: 0, mastered: 0, all: all?.length ?? 0 };
  all?.forEach((m) => { counts[m.review_status]++; if (m.review_status !== "mastered") counts.open++; });
  const shown = (all ?? []).filter((m) => tab === "all" || (tab === "open" ? m.review_status !== "mastered" : m.review_status === tab));
  const tabs: { id: typeof tab; label: string }[] = [
    { id: "open", label: "To review" },
    { id: "new", label: "New" },
    { id: "reviewing", label: "Reviewing" },
    { id: "mastered", label: "Mastered" },
    { id: "all", label: "All" },
  ];

  return (
    <div className="space-y-5 px-4 py-6 sm:px-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold lg:hidden">Mistake Notebook</h2>
          <p className="text-sm text-muted">Every wrong answer is a revision note. Re-attempt them: two correct answers in a row marks one mastered.</p>
        </div>
        <Button onClick={() => setEditing(blank())}><Plus size={16} /> Add a mistake</Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Mistakes by status" className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
              className={clsx("rounded-full border-[1.5px] border-line px-3 py-1.5 text-sm", tab === t.id ? "bg-sun font-semibold" : "bg-surface hover:bg-panel")}>
              {t.label} <span className="text-muted">{counts[t.id]}</span>
            </button>
          ))}
        </div>
        <div className="relative ml-auto w-full sm:w-64">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input aria-label="Search mistakes" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search questions" className={clsx(inputClass, "pl-9")} />
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">{[0, 1].map((i) => <div key={i} className="sm-card h-48 animate-pulse bg-panel" />)}</div>
      ) : shown.length ? (
        <div role="tabpanel" className="grid gap-4 md:grid-cols-2">
          {shown.map((m) => (
            <MistakeCard key={m.id} m={m} onEdit={() => setEditing({ id: m.id, question: m.question, my_answer: m.my_answer ?? "", correct_explanation: m.correct_explanation, source: m.source ?? "", planner_id: m.planner_id, subject_id: m.subject_id, topic_id: m.topic_id })} />
          ))}
        </div>
      ) : (
        <div className="sm-card mx-auto max-w-lg bg-cream p-8 text-center">
          <Mascot size={72} className="mx-auto" />
          <h3 className="mt-3 font-display text-lg font-bold">
            {counts.all === 0 ? "Your notebook is empty" : tab === "open" ? "Nothing left to review" : "Nothing here"}
          </h3>
          <p className="mt-1 text-sm text-muted">
            {counts.all === 0 ? "After a quiz or mock test, add the questions you got wrong and why." : tab === "open" ? "Every mistake is mastered. Nice work!" : "Try another tab or search."}
          </p>
          {counts.all > 0 && tab !== "all" && <Button variant="outline" className="mt-4" onClick={() => setTab("all")}><RotateCcw size={15} /> Show all</Button>}
        </div>
      )}

      <Dialog open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? "Edit mistake" : "Add a mistake"} size="lg">
        {editing && <MistakeForm key={editing.id ?? "new"} initial={editing} onDone={() => setEditing(null)} />}
      </Dialog>
    </div>
  );
}
