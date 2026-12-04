import clsx from "clsx";
import { Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "../components/ui/Button";
import { FormError } from "../components/ui/Dialog";
import { inputClass } from "../components/ui/Field";
import { Mascot } from "../components/ui/Mascot";
import { useRoutine, useRoutineMutation } from "../features/planner/hooks";
import { fmtTime } from "../lib/dates";
import type { DayType, RoutineBlock } from "../lib/types";

const DAYS: { id: DayType; label: string; blurb: string }[] = [
  { id: "weekday", label: "Weekdays", blurb: "Monday to Friday, around college or office." },
  { id: "saturday", label: "Saturday", blurb: "Learn & catch up: strengthen weak subjects." },
  { id: "sunday", label: "Sunday", blurb: "Test & reset: timed practice, analyse errors, plan the week." },
];

type Draft = { title: string; details: string; start_time: string; end_time: string };
const blank: Draft = { title: "", details: "", start_time: "", end_time: "" };

function BlockForm({ initial, submitLabel, busy, error, onSubmit, onCancel }: {
  initial: Draft; submitLabel: string; busy: boolean; error: Error | null; onSubmit: (d: Draft) => void; onCancel?: () => void;
}) {
  const [d, setD] = useState(initial);
  const submit = (e: FormEvent) => { e.preventDefault(); onSubmit({ ...d, title: d.title.trim(), details: d.details.trim() }); };
  return (
    // Lays out by the width it's given (not the screen's): one row when roomy, stacked in a narrow card.
    <div className="@container">
    <form onSubmit={submit} className="grid grid-cols-2 gap-3 @2xl:grid-cols-[7rem_7rem_minmax(0,12rem)_minmax(0,1fr)_auto] @2xl:items-end @2xl:gap-2">
      <label className="space-y-1 text-xs font-semibold">From<input type="time" value={d.start_time} onChange={(e) => setD({ ...d, start_time: e.target.value })} className={inputClass} /></label>
      <label className="space-y-1 text-xs font-semibold">To<input type="time" value={d.end_time} onChange={(e) => setD({ ...d, end_time: e.target.value })} className={inputClass} /></label>
      <label className="col-span-2 space-y-1 text-xs font-semibold @2xl:col-span-1">What<input required maxLength={120} value={d.title} placeholder="e.g. Study block 1" onChange={(e) => setD({ ...d, title: e.target.value })} className={inputClass} /></label>
      <label className="col-span-2 space-y-1 text-xs font-semibold @2xl:col-span-1">How to use it<input maxLength={1000} value={d.details} placeholder="e.g. Learn one topic; write it in your own words" onChange={(e) => setD({ ...d, details: e.target.value })} className={inputClass} /></label>
      <div className="col-span-2 flex gap-2 @2xl:col-span-1">
        <Button type="submit" size="sm" disabled={busy || !d.title.trim()}>{submitLabel}</Button>
        {onCancel && <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>}
      </div>
      <div className="col-span-2 @2xl:col-span-5"><FormError error={error} /></div>
    </form>
    </div>
  );
}

function BlockRow({ block }: { block: RoutineBlock }) {
  const [editing, setEditing] = useState(false);
  const update = useRoutineMutation<{ id: string } & Record<string, unknown>>("PATCH", (b) => `/routine/${b.id}`, ({ id: _, ...rest }) => rest);
  const remove = useRoutineMutation<string>("DELETE", (id) => `/routine/${id}`);
  const time = block.start_time ? `${fmtTime(block.start_time)}${block.end_time ? ` – ${fmtTime(block.end_time)}` : ""}` : "Any time";

  if (editing) {
    return (
      <li className="rounded-2xl border-[1.5px] border-line bg-cream p-3">
        <BlockForm
          initial={{ title: block.title, details: block.details, start_time: block.start_time?.slice(0, 5) ?? "", end_time: block.end_time?.slice(0, 5) ?? "" }}
          submitLabel="Save" busy={update.isPending} error={update.error} onCancel={() => setEditing(false)}
          onSubmit={(d) => update.mutate({ id: block.id, ...d, start_time: d.start_time || null, end_time: d.end_time || null }, { onSuccess: () => setEditing(false) })}
        />
      </li>
    );
  }
  return (
    <li className="flex items-start gap-3 border-b border-dotted border-hairline py-2.5 last:border-0">
      {/* Time sits in its own column on wider screens and above the title on phones. */}
      <span className="hidden w-36 shrink-0 text-sm font-semibold tabular-nums sm:block">{time}</span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold tabular-nums text-muted sm:hidden">{time}</p>
        <p className="font-semibold [overflow-wrap:anywhere]">{block.title}</p>
        {block.details && <p className="text-sm text-muted [overflow-wrap:anywhere]">{block.details}</p>}
      </div>
      <button type="button" onClick={() => setEditing(true)} aria-label={`Edit ${block.title}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-panel"><Pencil size={14} /></button>
      <button type="button" onClick={() => remove.mutate(block.id)} aria-label={`Delete ${block.title}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-panel"><Trash2 size={14} /></button>
    </li>
  );
}

export function RoutinePage() {
  const { data: blocks = [], isLoading } = useRoutine();
  const [day, setDay] = useState<DayType>("weekday");
  const [adding, setAdding] = useState(false);
  const add = useRoutineMutation<Record<string, unknown>>("POST", () => "/routine");
  const template = useRoutineMutation<void>("POST", () => "/routine/template");
  const shown = blocks.filter((b) => b.day_type === day);
  const meta = DAYS.find((d) => d.id === day)!;

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-7">
      <div>
        <h2 className="font-display text-2xl font-bold lg:hidden">Daily Routine</h2>
        <p className="text-sm text-muted">Plan your day around college or office. Don't cut sleep to follow the clock exactly; move blocks to times that really work for you.</p>
      </div>

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-[1.25rem] bg-panel" />
      ) : blocks.length === 0 ? (
        <div className="sm-card mx-auto max-w-lg bg-cream p-8 text-center">
          <Mascot size={72} className="mx-auto" />
          <h3 className="mt-3 font-display text-xl font-bold">No routine yet</h3>
          <p className="mt-1 text-sm text-muted">Start from the office-day routine (morning recall, two evening study blocks, question practice, and a weekend rhythm), then make it yours.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button onClick={() => template.mutate()} disabled={template.isPending}><Sparkles size={16} /> Use the office-day routine</Button>
            <Button variant="outline" onClick={() => setAdding(true)}><Plus size={16} /> Start blank</Button>
          </div>
          <FormError error={template.error} />
          {adding && (
            <div className="mt-5 text-left">
              <BlockForm initial={blank} submitLabel="Add" busy={add.isPending} error={add.error}
                onSubmit={(d) => add.mutate({ ...d, day_type: day, start_time: d.start_time || null, end_time: d.end_time || null }, { onSuccess: () => setAdding(false) })} />
            </div>
          )}
        </div>
      ) : (
        <section className="sm-card bg-surface p-5">
          <div role="tablist" aria-label="Day type" className="flex flex-wrap gap-1.5">
            {DAYS.map((d) => (
              <button key={d.id} role="tab" type="button" aria-selected={day === d.id} onClick={() => { setDay(d.id); setAdding(false); }}
                className={clsx("min-h-10 rounded-full border-[1.5px] border-line px-4 text-sm", day === d.id ? "bg-sun font-semibold" : "bg-surface hover:bg-panel")}>
                {d.label} <span className="text-muted">{blocks.filter((b) => b.day_type === d.id).length}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">{meta.blurb}</p>
          <ul role="tabpanel" className="mt-2">
            {shown.length ? shown.map((b) => <BlockRow key={b.id} block={b} />) : <li className="py-4 text-sm text-muted">Nothing planned for {meta.label.toLowerCase()} yet.</li>}
          </ul>
          <div className="mt-4">
            {adding ? (
              <BlockForm initial={blank} submitLabel="Add" busy={add.isPending} error={add.error} onCancel={() => setAdding(false)}
                onSubmit={(d) => add.mutate({ ...d, day_type: day, start_time: d.start_time || null, end_time: d.end_time || null }, { onSuccess: () => setAdding(false) })} />
            ) : (
              <Button variant="outline" size="sm" onClick={() => { add.reset(); setAdding(true); }}><Plus size={14} /> Add a block</Button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
