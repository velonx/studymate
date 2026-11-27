import clsx from "clsx";
import { ArrowLeft, NotebookPen, Pin, PinOff, Plus, Search, Trash2 } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Button } from "../components/ui/Button";
import { ConfirmDialog, FormError, Segmented } from "../components/ui/Dialog";
import { Field, inputClass } from "../components/ui/Field";
import { Mascot } from "../components/ui/Mascot";
import { useDeleteNote, useNotes, useSaveNote, type Links, type Note, type NoteKind } from "../features/learning/api";
import { LinkBadge, LinkPicker } from "../features/learning/LinkPicker";

const KINDS: { value: NoteKind; label: string }[] = [
  { value: "note", label: "Note" },
  { value: "revision", label: "Revision" },
  { value: "reflection", label: "Reflection" },
];

type Draft = { id?: string; kind: NoteKind; title: string; content: string; pinned: boolean } & Links;

const blank = (): Draft => ({ kind: "note", title: "", content: "", pinned: false, planner_id: null, subject_id: null, topic_id: null });

function toDraft(n: Note): Draft {
  return { id: n.id, kind: n.kind, title: n.title, content: n.content, pinned: n.pinned, planner_id: n.planner_id, subject_id: n.subject_id, topic_id: n.topic_id };
}

function when(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function Editor({ initial, onClose, onSaved }: { initial: Draft; onClose: () => void; onSaved: (n: Note) => void }) {
  const [d, setD] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const save = useSaveNote();
  const remove = useDeleteNote();
  const set = (patch: Partial<Draft>) => { setD((x) => ({ ...x, ...patch })); setDirty(true); };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate({ ...d, title: d.title.trim() }, { onSuccess: (n) => { setDirty(false); onSaved(n); } });
  };

  return (
    <form onSubmit={submit} className="sm-card flex h-full flex-col gap-4 bg-surface p-5">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full hover:bg-panel xl:hidden" aria-label="Back to notes"><ArrowLeft size={18} /></button>
        <Segmented<NoteKind> label="Type" value={d.kind} options={KINDS} onChange={(kind) => set({ kind })} />
        <button type="button" onClick={() => set({ pinned: !d.pinned })} aria-pressed={d.pinned} className={clsx("ml-auto flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold", d.pinned ? "bg-sun" : "hover:bg-panel")}>
          {d.pinned ? <PinOff size={15} /> : <Pin size={15} />} {d.pinned ? "Pinned" : "Pin"}
        </button>
      </div>
      <Field label="Title" value={d.title} required maxLength={200} autoFocus={!initial.id} placeholder="e.g. Normal forms cheat sheet" onChange={(e) => set({ title: e.target.value })} />
      <LinkPicker value={d} onChange={(links) => set(links)} />
      <div className="flex min-h-64 flex-1 flex-col space-y-1.5">
        <label htmlFor="note-content" className="block text-sm font-semibold">Notes</label>
        <textarea id="note-content" value={d.content} maxLength={20000} onChange={(e) => set({ content: e.target.value })}
          placeholder={d.kind === "reflection" ? "What went well? What was hard? What will you change?" : "Key points, formulas, examples…"}
          className={clsx(inputClass, "h-auto min-h-64 flex-1 resize-y py-3 leading-relaxed")} />
        <p className="text-right text-[11px] text-muted">{d.content.length.toLocaleString()} / 20,000</p>
      </div>
      <FormError error={save.error ?? remove.error} />
      <div className="flex items-center gap-2">
        {d.id && <Button type="button" variant="ghost" size="sm" onClick={() => setDeleting(true)}><Trash2 size={15} /> Delete</Button>}
        <span className="ml-auto text-xs text-muted" role="status">{save.isPending ? "Saving…" : dirty ? "Unsaved changes" : d.id ? "Saved" : ""}</span>
        <Button type="submit" disabled={save.isPending || !d.title.trim()}>{d.id ? "Save" : "Create note"}</Button>
      </div>
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        busy={remove.isPending}
        title="Delete this note?"
        body={<>“{d.title}” will be deleted permanently.</>}
        onConfirm={() => d.id && remove.mutate(d.id, { onSuccess: () => { setDeleting(false); onClose(); } })}
      />
    </form>
  );
}

export function NotesPage() {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<NoteKind | null>(null);
  const deferredQ = useDeferredValue(q.trim());
  const { data: notes, isLoading } = useNotes({ q: deferredQ, kind });
  const [open, setOpen] = useState<Draft | null>(null);

  const list = (
    <div className="space-y-3">
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input aria-label="Search notes" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search notes" className={clsx(inputClass, "pl-9")} />
      </div>
      <div role="group" aria-label="Filter by type" className="flex flex-wrap gap-1.5">
        {[{ value: null, label: "All" }, ...KINDS].map((k) => (
          <button key={k.label} type="button" aria-pressed={kind === k.value} onClick={() => setKind(k.value)}
            className={clsx("rounded-full border-[1.5px] border-line px-3 py-1 text-xs", kind === k.value ? "bg-sun font-semibold" : "bg-surface hover:bg-panel")}>
            {k.label}
          </button>
        ))}
      </div>
      {isLoading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-panel" />
      ) : !notes?.length ? (
        <div className="rounded-2xl border-2 border-dashed border-hairline p-6 text-center text-sm text-muted">
          {q || kind ? "No notes match." : "No notes yet. Capture key points, revision summaries and weekly reflections here."}
        </div>
      ) : (
        <ul className="space-y-2">
          {notes.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => setOpen(toDraft(n))}
                className={clsx("w-full rounded-2xl border-[1.5px] p-3 text-left transition", open?.id === n.id ? "border-line bg-nav-active" : "border-hairline bg-surface hover:border-line")}>
                <div className="flex items-start gap-2">
                  {n.pinned && <Pin size={13} className="mt-1 shrink-0" aria-label="Pinned" />}
                  <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{n.title}</span>
                  <span className="shrink-0 text-[11px] text-muted">{when(n.updated_at)}</span>
                </div>
                {n.content && <p className="mt-1 line-clamp-2 text-xs text-muted">{n.content}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-panel px-2 py-0.5 text-[11px] capitalize">{n.kind}</span>
                  <LinkBadge {...n} />
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="space-y-5 px-4 py-6 sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 max-w-xl">
          <h2 className="font-display text-2xl font-bold lg:hidden">Notes & Journal</h2>
          <p className="text-sm text-muted">Your notes, revision summaries and study reflections, linked to what you're studying.</p>
        </div>
        <Button onClick={() => setOpen(blank())} className="shrink-0"><Plus size={16} /> New note</Button>
      </div>
      {/* On wide screens both panes fill the window's height (the list scrolls on its own), so the page reads as one workspace. */}
      <div className="grid gap-5 xl:min-h-[max(28rem,calc(100dvh-14rem))] xl:grid-cols-[minmax(16rem,22rem)_1fr] xl:items-stretch">
        <div className={clsx("min-w-0 xl:max-h-[max(28rem,calc(100dvh-14rem))] xl:overflow-y-auto xl:pr-1", open && "hidden xl:block")}>{list}</div>
        {open ? (
          <Editor key={open.id ?? "new"} initial={open} onClose={() => setOpen(null)} onSaved={(n) => setOpen(toDraft(n))} />
        ) : (
          <div className="sm-card hidden flex-col items-center justify-center gap-3 bg-cream p-10 text-center xl:flex xl:h-full">
            <Mascot size={72} />
            <p className="font-display text-lg font-bold">Pick a note or start a new one</p>
            <p className="max-w-sm text-sm text-muted">Tip: write a short reflection after each study week; it makes the weekly review much easier.</p>
            <Button variant="outline" onClick={() => setOpen(blank())}><NotebookPen size={16} /> Write a note</Button>
          </div>
        )}
      </div>
    </div>
  );
}
