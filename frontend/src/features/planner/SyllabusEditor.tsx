import clsx from "clsx";
import { ArrowDown, ArrowUp, Check, ChevronDown, CircleDashed, Circle, FolderPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog, Dialog, FormError, Segmented } from "../../components/ui/Dialog";
import { Field, inputClass } from "../../components/ui/Field";
import type { Chapter, PlannerDetail, Priority, Subject, Topic } from "../../lib/types";
import {
  useCreateChapter,
  useCreateSubject,
  useCreateTopic,
  useDeleteChapter,
  useDeleteSubject,
  useDeleteTopic,
  useReorderTopics,
  useUpdateChapter,
  useUpdateSubject,
  useUpdateTopic,
} from "./hooks";
import { pct, PRIORITIES, SUBJECT_COLORS, TOPIC_STATUS } from "./meta";

type SubjectValues = Pick<Subject, "name" | "color" | "priority" | "difficulty" | "target_hours">;

function SubjectForm({ initial, submitLabel, busy, error, onSubmit }: {
  initial: SubjectValues;
  submitLabel: string;
  busy: boolean;
  error: Error | null;
  onSubmit: (v: SubjectValues) => void;
}) {
  const [v, setV] = useState(initial);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit({ ...v, name: v.name.trim() });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Subject name" required maxLength={120} data-autofocus value={v.name} placeholder="e.g. Operating Systems"
        onChange={(e) => setV({ ...v, name: e.target.value })} />
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-semibold">Colour</legend>
        <div className="flex flex-wrap gap-2">
          {SUBJECT_COLORS.map((c) => (
            <label key={c} className="cursor-pointer rounded-full has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
              <input type="radio" name="subject-color" className="sr-only" checked={v.color === c} onChange={() => setV({ ...v, color: c })} aria-label={`Colour ${c}`} />
              <span className={clsx("grid h-8 w-8 place-items-center rounded-full border-[1.5px] border-line", v.color === c && "ring-2 ring-ink ring-offset-2 ring-offset-surface")} style={{ background: c }}>
                {v.color === c && <Check size={14} className="text-[#1e1e1e]" />}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Segmented<Priority> label="Priority" value={v.priority} options={PRIORITIES} onChange={(priority) => setV({ ...v, priority })} />
        <Segmented<Priority> label="Difficulty" value={v.difficulty} options={PRIORITIES} onChange={(difficulty) => setV({ ...v, difficulty })} />
      </div>
      <Field label="Target hours (optional)" type="number" min={0} max={2000} step={0.5} value={v.target_hours ?? ""}
        onChange={(e) => setV({ ...v, target_hours: e.target.value === "" ? null : +e.target.value })} />
      <FormError error={error} />
      <div className="flex justify-end"><Button type="submit" disabled={busy}>{busy ? "Saving…" : submitLabel}</Button></div>
    </form>
  );
}

function StatusIcon({ status }: { status: Topic["status"] }) {
  if (status === "completed") return <span className="grid h-6 w-6 place-items-center rounded-full border-[1.5px] border-line bg-accent text-on-accent"><Check size={13} strokeWidth={3} /></span>;
  if (status === "in_progress") return <span className="grid h-6 w-6 place-items-center rounded-full border-[1.5px] border-line bg-sun"><CircleDashed size={13} strokeWidth={2.5} /></span>;
  return <span className="grid h-6 w-6 place-items-center rounded-full border-[1.5px] border-line bg-surface"><Circle size={0} /></span>;
}

function TopicRow({ topic, first, last, chapters, onMove }: {
  topic: Topic;
  first: boolean;
  last: boolean;
  chapters: Chapter[];
  onMove: (topic: Topic, dir: -1 | 1) => void;
}) {
  const update = useUpdateTopic();
  const remove = useDeleteTopic();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(topic.title);
  const next = TOPIC_STATUS[topic.status].next;

  const save = () => {
    setEditing(false);
    const t = title.trim();
    if (t && t !== topic.title) update.mutate({ id: topic.id, title: t });
    else setTitle(topic.title);
  };

  return (
    <li className="group flex items-center gap-2.5 rounded-xl px-1.5 py-1 hover:bg-panel">
      <button
        type="button"
        onClick={() => update.mutate({ id: topic.id, status: next })}
        aria-label={`${topic.title}: ${TOPIC_STATUS[topic.status].label}. Mark ${TOPIC_STATUS[next].label.toLowerCase()}`}
        title={`${TOPIC_STATUS[topic.status].label} — click for ${TOPIC_STATUS[next].label.toLowerCase()}`}
        className="shrink-0 rounded-full"
      >
        <StatusIcon status={topic.status} />
      </button>
      {editing ? (
        <input
          autoFocus
          aria-label="Topic name"
          className={`${inputClass} h-8 flex-1 px-2`}
          value={title}
          maxLength={200}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") { setTitle(topic.title); setEditing(false); }
          }}
        />
      ) : (
        <button type="button" onClick={() => setEditing(true)} className={clsx("-my-1.5 min-h-9 min-w-0 flex-1 py-1.5 text-left text-sm leading-snug [overflow-wrap:anywhere]", topic.status === "completed" && "text-muted line-through")}>
          {topic.title}
        </button>
      )}
      <div className="flex shrink-0 items-center opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
        {chapters.length > 0 && (
          <label className="relative grid h-7 w-7 place-items-center rounded-full hover:bg-surface" title="Move to chapter">
            <ChevronDown size={14} />
            <select
              aria-label={`Chapter for ${topic.title}`}
              value={topic.chapter_id ?? ""}
              onChange={(e) => update.mutate({ id: topic.id, chapter_id: e.target.value || null })}
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              <option value="">No chapter</option>
              {chapters.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
        )}
        <button type="button" disabled={first} onClick={() => onMove(topic, -1)} aria-label={`Move ${topic.title} up`} className="grid h-7 w-7 place-items-center rounded-full hover:bg-surface disabled:opacity-30"><ArrowUp size={14} /></button>
        <button type="button" disabled={last} onClick={() => onMove(topic, 1)} aria-label={`Move ${topic.title} down`} className="grid h-7 w-7 place-items-center rounded-full hover:bg-surface disabled:opacity-30"><ArrowDown size={14} /></button>
        <button type="button" onClick={() => remove.mutate(topic.id)} aria-label={`Delete ${topic.title}`} className="grid h-7 w-7 place-items-center rounded-full hover:bg-surface"><Trash2 size={14} /></button>
      </div>
    </li>
  );
}

const HEADING = /^#+\s*/;

function AddTopic({ subjectId, chapterId = null, label = "New topic" }: { subjectId: string; chapterId?: string | null; label?: string }) {
  const create = useCreateTopic();
  const createChapter = useCreateChapter();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);

  // Pasting a list (one topic per line) adds them all, in order. Outside a chapter,
  // a line starting with "#" (e.g. "# Unit 2: Memory") creates a chapter for the lines below it.
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const lines = title.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 80);
    if (!lines.length) return;
    setBusy(true);
    try {
      let target = chapterId;
      for (const line of lines) {
        if (chapterId === null && HEADING.test(line)) {
          const heading = line.replace(HEADING, "").trim();
          if (heading) target = (await createChapter.mutateAsync({ subjectId, title: heading.slice(0, 200) })).id;
          continue;
        }
        const t = line.replace(/^[\s\-•*\d.)]+/, "").trim();
        if (t) await create.mutateAsync({ subjectId, chapterId: target, title: t.slice(0, 200) });
      }
      setTitle("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-2 flex gap-2">
      <textarea
        rows={1}
        aria-label={label}
        placeholder={chapterId ? "Add a topic to this chapter" : "Add a topic — or paste a list"}
        title={chapterId ? undefined : "Paste one topic per line. Start a line with # to make it a chapter heading."}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
        className={`${inputClass} h-9 min-h-9 flex-1 resize-none py-1.5 field-sizing-content max-h-40`}
      />
      <Button type="submit" variant="outline" size="icon" disabled={busy || !title.trim()} aria-label="Add topic"><Plus size={16} /></Button>
      {(create.error ?? createChapter.error) && <span role="alert" className="sr-only">{(create.error ?? createChapter.error)!.message}</span>}
    </form>
  );
}

function ChapterSection({ chapter, subjectId, topics, renderTopics }: {
  chapter: Chapter;
  subjectId: string;
  topics: Topic[];
  renderTopics: (topics: Topic[]) => React.ReactNode;
}) {
  const update = useUpdateChapter();
  const remove = useDeleteChapter();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(chapter.title);
  const done = topics.filter((t) => t.status === "completed").length;

  const save = () => {
    setEditing(false);
    const t = title.trim();
    if (t && t !== chapter.title) update.mutate({ id: chapter.id, title: t });
    else setTitle(chapter.title);
  };

  return (
    <section aria-label={chapter.title} className="rounded-2xl border-[1.5px] border-hairline p-2">
      <div className="group flex items-center gap-2 px-1.5 pb-1">
        {editing ? (
          <input autoFocus aria-label="Chapter name" className={`${inputClass} h-8 flex-1 px-2 font-semibold`} value={title} maxLength={200}
            onChange={(e) => setTitle(e.target.value)} onBlur={save}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
              if (e.key === "Escape") { setTitle(chapter.title); setEditing(false); }
            }} />
        ) : (
          <h4 className="min-w-0 flex-1">
            <button type="button" onClick={() => setEditing(true)} className="-my-2 min-h-8 w-full py-2 text-left text-xs font-bold uppercase tracking-wide text-ink/80 [overflow-wrap:anywhere]">
              {chapter.title}
            </button>
          </h4>
        )}
        <span className="shrink-0 text-[11px] text-muted">{done}/{topics.length}</span>
        <button type="button" onClick={() => remove.mutate(chapter.id)} aria-label={`Delete chapter ${chapter.title}`} title="Delete chapter (keeps its topics)"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full opacity-100 hover:bg-panel sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100">
          <Trash2 size={13} />
        </button>
      </div>
      {topics.length > 0 ? renderTopics(topics) : <p className="px-1.5 py-1 text-xs text-muted">No topics in this chapter yet.</p>}
      <AddTopic subjectId={subjectId} chapterId={chapter.id} label={`New topic in ${chapter.title}`} />
    </section>
  );
}

function AddChapter({ subjectId }: { subjectId: string }) {
  const create = useCreateChapter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-2 flex h-8 items-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-muted hover:bg-panel hover:text-ink">
        <FolderPlus size={14} /> Add chapter
      </button>
    );
  }
  return (
    <form
      className="mt-2 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const t = title.trim();
        if (t) create.mutate({ subjectId, title: t }, { onSuccess: () => { setTitle(""); setOpen(false); } });
      }}
    >
      <input autoFocus aria-label="New chapter" placeholder="Chapter or unit name" maxLength={200} value={title}
        onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setOpen(false)} className={`${inputClass} h-9 flex-1`} />
      <Button type="submit" size="sm" disabled={create.isPending || !title.trim()}>Add</Button>
    </form>
  );
}

function SubjectCard({ subject }: { subject: Subject }) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const update = useUpdateSubject();
  const remove = useDeleteSubject();
  const reorder = useReorderTopics();
  const [order, setOrder] = useState<string[] | null>(null);

  const topics = order ? order.map((id) => subject.topics.find((t) => t.id === id)!).filter(Boolean) : subject.topics;
  const done = subject.topics.filter((t) => t.status === "completed").length;
  const progress = pct(done, subject.topics.length);

  // Topics keep one order per subject; moving swaps a topic with its neighbour in the same chapter.
  const move = (topic: Topic, dir: -1 | 1) => {
    const group = topics.filter((t) => t.chapter_id === topic.chapter_id);
    const neighbour = group[group.indexOf(topic) + dir];
    if (!neighbour) return;
    const ids = topics.map((t) => t.id);
    const a = ids.indexOf(topic.id);
    const b = ids.indexOf(neighbour.id);
    [ids[a], ids[b]] = [ids[b], ids[a]];
    setOrder(ids); // optimistic
    reorder.mutate({ subjectId: subject.id, ids }, { onSettled: () => setOrder(null) });
  };

  const ungrouped = topics.filter((t) => !t.chapter_id || !subject.chapters.some((c) => c.id === t.chapter_id));
  const renderTopics = (list: Topic[]) => (
    <ol className="space-y-0.5">
      {list.map((t, i) => (
        <TopicRow key={t.id} topic={t} first={i === 0} last={i === list.length - 1} chapters={subject.chapters} onMove={move} />
      ))}
    </ol>
  );

  return (
    <section className="sm-card flex flex-col overflow-clip bg-surface">
      <header className="flex items-center gap-3 border-b-[1.5px] border-line px-4 py-3" style={{ background: `color-mix(in srgb, ${subject.color} 45%, var(--surface))` }}>
        <span className="h-4 w-4 shrink-0 rounded-full border-[1.5px] border-line" style={{ background: subject.color }} />
        <div className="min-w-0 flex-1">
          <h3 className="font-display font-bold leading-tight [overflow-wrap:anywhere]">{subject.name}</h3>
          <p className="text-[11px] text-ink/70">
            {done}/{subject.topics.length} topics · {subject.priority} priority{subject.target_hours ? ` · ${subject.target_hours}h target` : ""}
          </p>
        </div>
        <span className="font-display text-lg font-bold">{progress}%</span>
        <button type="button" onClick={() => { update.reset(); setEditing(true); }} aria-label={`Edit ${subject.name}`} className="grid h-8 w-8 place-items-center rounded-full hover:bg-surface/70"><Pencil size={15} /></button>
        <button type="button" onClick={() => setDeleting(true)} aria-label={`Delete ${subject.name}`} className="grid h-8 w-8 place-items-center rounded-full hover:bg-surface/70"><Trash2 size={15} /></button>
      </header>
      <div className="flex-1 p-3">
        {topics.length === 0 && subject.chapters.length === 0 && (
          <p className="px-1.5 py-2 text-sm text-muted">No topics yet. Add chapters or topics you need to cover.</p>
        )}
        {ungrouped.length > 0 && renderTopics(ungrouped)}
        {subject.chapters.length > 0 && (
          <div className="mt-2 space-y-2">
            {subject.chapters.map((c) => (
              <ChapterSection key={c.id} chapter={c} subjectId={subject.id} topics={topics.filter((t) => t.chapter_id === c.id)} renderTopics={renderTopics} />
            ))}
          </div>
        )}
        <AddTopic subjectId={subject.id} label={subject.chapters.length ? "New topic without a chapter" : "New topic"} />
        <AddChapter subjectId={subject.id} />
      </div>

      <Dialog open={editing} onClose={() => setEditing(false)} title="Edit subject">
        <SubjectForm
          initial={subject}
          submitLabel="Save subject"
          busy={update.isPending}
          error={update.error}
          onSubmit={(v) => update.mutate({ id: subject.id, ...v }, { onSuccess: () => setEditing(false) })}
        />
      </Dialog>
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        busy={remove.isPending}
        onConfirm={() => remove.mutate(subject.id, { onSuccess: () => setDeleting(false) })}
        title={`Delete ${subject.name}?`}
        body={<>Its {subject.chapters.length ? `${subject.chapters.length} chapters and ` : ""}{subject.topics.length} topics are deleted too. Scheduled tasks for this subject are kept, without a subject label.</>}
      />
    </section>
  );
}

export function SyllabusEditor({ planner }: { planner: PlannerDetail }) {
  const [adding, setAdding] = useState(false);
  const create = useCreateSubject(planner.id);
  const nextColor = SUBJECT_COLORS[planner.subjects.length % SUBJECT_COLORS.length];

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {planner.subjects.map((s) => <SubjectCard key={s.id} subject={s} />)}
      <button
        type="button"
        onClick={() => { create.reset(); setAdding(true); }}
        className="grid min-h-40 place-items-center rounded-[1.25rem] border-2 border-dashed border-line/60 text-sm font-semibold text-muted transition hover:border-line hover:bg-panel hover:text-ink"
      >
        <span className="flex flex-col items-center gap-2"><Plus size={22} /> Add a subject</span>
      </button>

      <Dialog open={adding} onClose={() => setAdding(false)} title="Add subject">
        <SubjectForm
          initial={{ name: "", color: nextColor, priority: "medium", difficulty: "medium", target_hours: null }}
          submitLabel="Add subject"
          busy={create.isPending}
          error={create.error}
          onSubmit={(v) => create.mutate(v, { onSuccess: () => setAdding(false) })}
        />
      </Dialog>
    </div>
  );
}
