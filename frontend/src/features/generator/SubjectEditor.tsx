import clsx from "clsx";
import { Plus, Sparkles, Trash2, X } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "../../components/ui/Button";
import { FormError, Segmented } from "../../components/ui/Dialog";
import { inputClass } from "../../components/ui/Field";
import type { Priority } from "../../lib/types";
import { PRIORITIES, SUBJECT_COLORS } from "../planner/meta";
import { useParseSyllabus, type ChapterDraft, type SubjectDraft } from "./api";

const MINUTES = [15, 30, 45, 60, 90, 120, 180, 240];
// Own classes rather than overriding inputClass: conflicting width/height utilities
// resolve by stylesheet order, not by the order they're written in.
const compactField =
  "h-8 rounded-lg border-[1.5px] border-line bg-surface px-2 text-[13px] text-ink focus:outline-none focus:ring-2 focus:ring-accent";

export type SubjectState = SubjectDraft & { key: string; text: string; source?: "ai" | "rules"; warnings?: string[] };

export function newSubject(index: number): SubjectState {
  return {
    key: crypto.randomUUID(),
    name: "",
    color: SUBJECT_COLORS[index % SUBJECT_COLORS.length],
    priority: "medium",
    difficulty: "medium",
    chapters: [],
    text: "",
  };
}

export const topicCount = (s: SubjectDraft) => s.chapters.reduce((n, c) => n + c.topics.length, 0);

export function SubjectEditor({
  subject,
  index,
  aiEnabled,
  onChange,
  onRemove,
}: {
  subject: SubjectState;
  index: number;
  aiEnabled: boolean;
  onChange: (s: SubjectState) => void;
  onRemove?: () => void;
}) {
  const parse = useParseSyllabus();
  const ids = { name: useId(), text: useId() };
  const [newTopic, setNewTopic] = useState("");
  const set = (patch: Partial<SubjectState>) => onChange({ ...subject, ...patch });
  const count = topicCount(subject);

  const extract = () =>
    parse.mutate(
      { subject: subject.name || `Subject ${index + 1}`, text: subject.text },
      { onSuccess: (r) => set({ chapters: r.chapters, source: r.source, warnings: r.warnings }) },
    );

  const updateChapters = (fn: (chapters: ChapterDraft[]) => ChapterDraft[]) => set({ chapters: fn(structuredClone(subject.chapters)).filter((c) => c.topics.length) });

  const addTopic = () => {
    const title = newTopic.trim();
    if (!title) return;
    updateChapters((cs) => {
      const loose = cs.find((c) => c.title === null);
      if (loose) loose.topics.push({ title, estimated_minutes: 60 });
      else cs.push({ title: null, topics: [{ title, estimated_minutes: 60 }] });
      return cs;
    });
    setNewTopic("");
  };

  return (
    <section className="sm-card overflow-clip bg-surface">
      <header className="flex flex-wrap items-center gap-3 border-b-[1.5px] border-line px-4 py-3" style={{ background: `color-mix(in srgb, ${subject.color} 45%, var(--surface))` }}>
        <span className="h-4 w-4 shrink-0 rounded-full border-[1.5px] border-line" style={{ background: subject.color }} />
        <label htmlFor={ids.name} className="sr-only">Subject {index + 1} name</label>
        <input
          id={ids.name}
          value={subject.name}
          maxLength={120}
          required
          placeholder={`Subject ${index + 1}, e.g. Operating Systems`}
          onChange={(e) => set({ name: e.target.value })}
          className="min-w-0 flex-1 bg-transparent font-display text-lg font-bold placeholder:font-normal placeholder:text-ink/50 focus:outline-none"
        />
        <span className="text-xs font-semibold text-ink/70">{count} topics</span>
        {onRemove && (
          <button type="button" onClick={onRemove} aria-label={`Remove ${subject.name || `subject ${index + 1}`}`} className="grid h-8 w-8 place-items-center rounded-full hover:bg-surface/70"><Trash2 size={15} /></button>
        )}
      </header>

      <div className="space-y-4 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Segmented<Priority> label="Priority" value={subject.priority} options={PRIORITIES} onChange={(priority) => set({ priority })} />
          <Segmented<Priority> label="Difficulty" value={subject.difficulty} options={PRIORITIES} onChange={(difficulty) => set({ difficulty })} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={ids.text} className="block text-sm font-semibold">Syllabus for this subject</label>
          <textarea
            id={ids.text}
            rows={4}
            maxLength={20000}
            value={subject.text}
            onChange={(e) => set({ text: e.target.value })}
            placeholder={"Paste it from your course outline, e.g.\nUnit 1: Processes - process states, CPU scheduling\nUnit 2: Memory - paging, segmentation"}
            className={`${inputClass} h-auto py-2.5 leading-relaxed`}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" disabled={!subject.text.trim() || parse.isPending} onClick={extract}>
              <Sparkles size={14} /> {parse.isPending ? "Reading syllabus…" : count ? "Extract again" : "Extract topics"}
            </Button>
            <p className="text-xs text-muted">
              {aiEnabled ? "AI organises your text into chapters and topics. It never adds topics that aren't in your text." : "Topics are split from your text line by line. Add an AI key on the server for smarter extraction."}
            </p>
          </div>
          <FormError error={parse.error} />
        </div>

        {(subject.warnings?.length ?? 0) > 0 && (
          <ul className="space-y-1 rounded-xl border-[1.5px] border-line bg-sun/50 px-3 py-2 text-xs" role="status">
            {subject.warnings!.map((w) => <li key={w}>{w}</li>)}
          </ul>
        )}

        {count > 0 && (
          <div className="space-y-3">
            <p className="text-xs text-muted">
              {subject.source === "ai" ? "Extracted by AI" : subject.source === "rules" ? "Split from your text" : "Your topics"} — check them, fix names and adjust time estimates.
            </p>
            {subject.chapters.map((c, ci) => (
              <div key={ci} className="rounded-2xl border-[1.5px] border-hairline p-2.5">
                {c.title !== null && (
                  <input
                    aria-label="Chapter title"
                    value={c.title}
                    maxLength={200}
                    onChange={(e) => updateChapters((cs) => { cs[ci].title = e.target.value; return cs; })}
                    className="mb-1.5 w-full rounded-lg bg-transparent px-1.5 py-1 text-sm font-bold hover:bg-panel focus:bg-panel focus:outline-none"
                  />
                )}
                <ol className="space-y-1">
                  {c.topics.map((t, ti) => (
                    <li key={ti} className="flex items-center gap-2">
                      <input
                        aria-label="Topic"
                        value={t.title}
                        maxLength={200}
                        onChange={(e) => updateChapters((cs) => { cs[ci].topics[ti].title = e.target.value; return cs; })}
                        className={clsx(compactField, "min-w-0 flex-1")}
                      />
                      <select
                        aria-label={`Study time for ${t.title}`}
                        value={t.estimated_minutes}
                        onChange={(e) => updateChapters((cs) => { cs[ci].topics[ti].estimated_minutes = +e.target.value; return cs; })}
                        className={clsx(compactField, "w-[5.5rem] shrink-0 px-1.5")}
                      >
                        {[...new Set([...MINUTES, t.estimated_minutes])].sort((a, b) => a - b).map((m) => (
                          <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} h`}</option>
                        ))}
                      </select>
                      <button type="button" aria-label={`Remove ${t.title}`} onClick={() => updateChapters((cs) => { cs[ci].topics.splice(ti, 1); return cs; })}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-panel"><X size={14} /></button>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          <input
            aria-label="Add a topic by hand"
            placeholder="Add a topic by hand"
            value={newTopic}
            maxLength={200}
            onChange={(e) => setNewTopic(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTopic(); } }}
            className={clsx(compactField, "h-9 min-w-0 flex-1 text-sm")}
          />
          <Button type="button" variant="outline" size="icon" aria-label="Add topic" disabled={!newTopic.trim()} onClick={addTopic}><Plus size={16} /></Button>
        </div>
      </div>
    </section>
  );
}
