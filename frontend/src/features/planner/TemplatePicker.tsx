import clsx from "clsx";
import { Download, Pencil, Trash2, Upload } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { FormError } from "../../components/ui/Dialog";
import { Field, inputClass } from "../../components/ui/Field";
import { addDays, fmt, fromISO, todayISO } from "../../lib/dates";
import {
  downloadTemplate, useApplyTemplate, useDeleteTemplate, useImportTemplate, useRenameTemplate, useTemplates, type PlannerTemplate,
} from "./hooks";

const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

/** Monday on or after `iso`: template weeks always start on a Monday. */
function nextMonday(iso: string): string {
  return addDays(iso, (8 - fromISO(iso).getDay()) % 7);
}

function TemplateCard({ t, selected, onSelect }: { t: PlannerTemplate; selected: boolean; onSelect: () => void }) {
  const rename = useRenameTemplate();
  const remove = useDeleteTemplate();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(t.title);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const saveTitle = () => title.trim() && rename.mutate({ id: t.id, title: title.trim(), description: t.description }, { onSuccess: () => setEditing(false) });

  return (
    <div className={clsx("rounded-2xl border-[1.5px] p-4", selected ? "border-line bg-cream" : "border-hairline")}>
      {editing ? (
        // Not a <form>: this card sits inside the picker's form, and forms can't nest.
        <div className="flex gap-2">
          <input aria-label="Template name" maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveTitle(); } if (e.key === "Escape") setEditing(false); }} />
          <Button type="button" size="sm" disabled={rename.isPending || !title.trim()} onClick={saveTitle}>Save</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
        </div>
      ) : (
        <button type="button" role="radio" aria-checked={selected} onClick={onSelect} className="block w-full text-left">
          <p className="font-display font-bold">{t.title}</p>
          {t.description && <p className="mt-0.5 text-sm text-muted">{t.description}</p>}
          <p className="mt-2 text-xs font-semibold">
            {t.weeks} {t.weeks === 1 ? "week" : "weeks"} · {t.subjects.length} subjects · {t.topics} topics · {t.tasks} tasks{t.has_routine ? " · routine" : ""}
          </p>
          {t.subjects.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">{t.subjects.slice(0, 8).map((s) => <span key={s} className="rounded-full bg-panel px-2 py-0.5 text-[11px]">{s}</span>)}</div>
          )}
        </button>
      )}
      {t.source === "mine" && !editing && (
        <div className="mt-3 flex flex-wrap items-center gap-1">
          <Button type="button" size="sm" variant="ghost" onClick={() => downloadTemplate(t)}><Download size={14} /> Download to share</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => { setTitle(t.title); setEditing(true); }}><Pencil size={14} /> Rename</Button>
          {confirmDelete ? (
            <>
              <span className="text-xs">Delete this template?</span>
              <Button type="button" size="sm" variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(t.id)}>Delete</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>Keep</Button>
            </>
          ) : (
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDelete(true)}><Trash2 size={14} /> Delete</Button>
          )}
        </div>
      )}
      <FormError error={rename.error ?? remove.error} />
    </div>
  );
}

export function TemplatePicker() {
  const { data: templates = [], isLoading } = useTemplates();
  const apply = useApplyTemplate();
  const importFile = useImportTemplate();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [start, setStart] = useState(todayISO());
  const [exam, setExam] = useState("");
  const [routine, setRoutine] = useState(true);
  const [fileError, setFileError] = useState<Error | null>(null);
  const mine = templates.filter((t) => t.source === "mine");
  const starters = templates.filter((t) => t.source === "starter");
  const chosen = templates.find((t) => t.id === chosenId) ?? templates[0];
  const monday = nextMonday(start);

  const pickFile = async (file: File | undefined) => {
    setFileError(null);
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setFileError(new Error("That file is larger than 2 MB."));
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    try {
      const card = await importFile.mutateAsync(JSON.parse(await file.text()));
      setChosenId(card.id);
    } catch (e) {
      setFileError(e instanceof SyntaxError ? new Error("That file isn't a StudyMate template.") : (e as Error));
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!chosen) return;
    apply.mutate(
      { template: chosen, start_date: start, exam_date: exam || null, include_routine: routine },
      { onSuccess: ({ planner_id }) => navigate(`/planner/${planner_id}?tab=roadmap`) },
    );
  };

  if (isLoading) return <div className="h-40 animate-pulse rounded-2xl bg-panel" />;
  return (
    <form onSubmit={submit} className="space-y-5">
      <section role="radiogroup" aria-label="My templates" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-bold">My templates</h3>
          <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-semibold hover:bg-panel has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
            <Upload size={14} /> {importFile.isPending ? "Importing…" : "Import a template file"}
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
          </label>
        </div>
        {mine.length ? (
          mine.map((t) => <TemplateCard key={t.id} t={t} selected={chosen?.id === t.id} onSelect={() => setChosenId(t.id)} />)
        ) : (
          <p className="rounded-2xl border-2 border-dashed border-hairline p-4 text-sm text-muted">
            Build a planner the way you like it, then use <b>Save as template</b> on its page to reuse it or share it with classmates.
          </p>
        )}
        <FormError error={fileError} />
      </section>

      {starters.length > 0 && (
        <section role="radiogroup" aria-label="Starter templates" className="space-y-2">
          <h3 className="font-display font-bold">Starter templates</h3>
          {starters.map((t) => <TemplateCard key={t.id} t={t} selected={chosen?.id === t.id} onSelect={() => setChosenId(t.id)} />)}
        </section>
      )}

      {chosen && (
        <section className="space-y-4 border-t-[1.5px] border-hairline pt-4">
          <p className="text-sm">Using <b>{chosen.title}</b></p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start" type="date" required value={start} min={todayISO()} onChange={(e) => setStart(e.target.value)}
              hint={`Week 1 begins Monday ${fmt(monday, { day: "numeric", month: "short" })}.`} />
            <Field label="Exam date (optional)" type="date" value={exam} min={monday} onChange={(e) => setExam(e.target.value)} hint="Shown as a countdown." />
          </div>
          {chosen.has_routine && (
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={routine} onChange={(e) => setRoutine(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]" />
              <span>Also add this template's daily routine if I don't have a routine yet.</span>
            </label>
          )}
          <p className="text-xs text-muted">You'll get a normal planner: rename, edit, move or delete anything afterwards.</p>
          <FormError error={apply.error} />
          <div className="flex justify-end"><Button type="submit" disabled={apply.isPending}>{apply.isPending ? "Creating…" : "Create planner"}</Button></div>
        </section>
      )}
    </form>
  );
}
