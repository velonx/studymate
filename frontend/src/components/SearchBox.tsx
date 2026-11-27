import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { BookOpen, CalendarCheck, ListTodo, NotebookPen, Search, TriangleAlert, type LucideIcon } from "lucide-react";
import { useDeferredValue, useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";

type Hit = { kind: "planner" | "topic" | "task" | "note" | "mistake"; title: string; subtitle: string; url: string };

const ICONS: Record<Hit["kind"], LucideIcon> = { planner: ListTodo, topic: BookOpen, task: CalendarCheck, note: NotebookPen, mistake: TriangleAlert };

/** Combobox search across the student's own planners, topics, tasks, notes and mistakes. */
export function SearchBox({ autoFocus, onNavigate, className }: { autoFocus?: boolean; onNavigate?: () => void; className?: string }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const term = useDeferredValue(q.trim());
  const listId = useId();
  const navigate = useNavigate();
  const { data: hits = [], isFetching } = useQuery({
    queryKey: ["search", term],
    queryFn: () => api<Hit[]>(`/search?q=${encodeURIComponent(term)}`),
    enabled: term.length >= 2,
    staleTime: 10_000,
  });
  const show = open && term.length >= 2;

  const go = (hit: Hit) => {
    setOpen(false);
    setQ("");
    navigate(hit.url);
    onNavigate?.();
  };

  return (
    <div className={clsx("relative", className)}>
      <label className="flex h-10 items-center gap-2 rounded-full border-[1.5px] border-line bg-surface px-4">
        <Search size={17} className="shrink-0 text-muted" />
        <input
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-activedescendant={show && hits[active] ? `${listId}-${active}` : undefined}
          aria-label="Search your planners, notes and mistakes"
          placeholder="Search topics, notes…"
          // Inside a <dialog>, React autoFocus runs too early; the Dialog focuses this marker.
          data-autofocus={autoFocus || undefined}
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === "Enter" && hits[active]) { e.preventDefault(); go(hits[active]); }
            if (e.key === "Escape") setOpen(false);
          }}
          className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted"
        />
      </label>
      {show && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-12 z-30 max-h-96 overflow-y-auto rounded-2xl border-[1.5px] border-line bg-surface p-1.5 shadow-[0_3px_0_var(--line)]">
          {hits.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-muted">{isFetching ? "Searching…" : `Nothing found for “${term}”`}</li>
          ) : (
            hits.map((h, i) => {
              const Icon = ICONS[h.kind];
              return (
                <li key={`${h.kind}-${h.url}-${i}`} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()} onClick={() => go(h)} onMouseEnter={() => setActive(i)}
                  className={clsx("flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2", i === active && "bg-nav-active")}>
                  <Icon size={16} className="shrink-0 text-muted" aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{h.title}</span>
                    <span className="block truncate text-xs text-muted">{h.subtitle}</span>
                  </span>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
