import clsx from "clsx";
import { Check } from "lucide-react";
import { useRef } from "react";
import { useMe, useUpdateAccount } from "../features/auth/useAuth";
import { ACCENTS, applyAccent, applyTheme, onAccent, THEMES } from "../lib/theme";

export function ThemesPage() {
  const { data: me } = useMe();
  const update = useUpdateAccount();
  const current = me?.preferences.theme;
  const accent = me?.preferences.accent_color ?? "default";
  const custom = accent !== "default" && !ACCENTS.some((a) => a.hex.toLowerCase() === accent.toLowerCase());
  const saveTimer = useRef<number>(undefined);
  // Preview instantly; save once the student stops dragging the custom picker.
  const pickAccent = (value: string, delay = 0) => {
    applyAccent(value);
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => update.mutate({ preferences: { accent_color: value } }), delay);
  };

  return (
    <div className="px-4 py-6 sm:px-7">
      <p className="max-w-xl text-sm text-muted">Pick the workspace that helps you focus. Every theme keeps the same layout, so nothing moves around.</p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {THEMES.map((t) => (
          <button
            key={t.id}
            data-theme={t.id}
            aria-pressed={current === t.id}
            onClick={() => { applyTheme(t.id); update.mutate({ preferences: { theme: t.id } }); }}
            className={clsx("sm-card bg-surface p-4 text-left text-ink transition hover:-translate-y-0.5", current === t.id && "ring-4 ring-accent")}
          >
            <div className="rounded-xl bg-backdrop p-3">
              <div className="grid grid-cols-4 gap-2">
                {["bg-cream", "bg-sky", "bg-sun", "bg-rose"].map((c) => <div key={c} className={`sm-card h-10 ${c}`} />)}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <div className="h-2 flex-1 rounded-full bg-hairline"><div className="h-full w-2/3 rounded-full bg-accent" /></div>
                <span className="rounded-full bg-accent px-2 text-[10px] font-semibold text-on-accent">Go</span>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between">
              <span className="font-display text-lg font-bold">{t.name}</span>
              {current === t.id && <span className="grid h-6 w-6 place-items-center rounded-full bg-accent text-on-accent"><Check size={14} /></span>}
            </div>
            <p className="text-sm text-muted">{t.blurb}</p>
          </button>
        ))}
      </div>

      <section className="sm-card mt-8 max-w-3xl bg-surface p-5">
        <h2 className="font-display text-lg font-bold">Accent colour</h2>
        <p className="text-sm text-muted">Used for buttons, progress and highlights. Text on it switches between dark and white so it stays readable.</p>
        <div role="radiogroup" aria-label="Accent colour" className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" role="radio" aria-checked={accent === "default"} onClick={() => pickAccent("default")}
            className={clsx("h-10 rounded-full border-[1.5px] border-line px-4 text-sm", accent === "default" ? "bg-sun font-semibold" : "bg-surface hover:bg-panel")}>
            Theme default
          </button>
          {ACCENTS.map((a) => {
            const selected = accent.toLowerCase() === a.hex.toLowerCase();
            return (
              <button key={a.hex} type="button" role="radio" aria-checked={selected} aria-label={a.name} title={a.name} onClick={() => pickAccent(a.hex)}
                className={clsx("grid h-10 w-10 place-items-center rounded-full border-[1.5px] border-line", selected && "ring-2 ring-ink ring-offset-2 ring-offset-surface")}
                style={{ background: a.hex, color: onAccent(a.hex) }}>
                {selected && <Check size={16} strokeWidth={3} />}
              </button>
            );
          })}
          <label className={clsx("flex h-10 cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-line px-3 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent", custom ? "bg-sun font-semibold" : "bg-surface hover:bg-panel")}>
            <input type="color" value={custom ? accent : "#E8730C"} onChange={(e) => pickAccent(e.target.value, 500)} className="h-6 w-6 cursor-pointer rounded-full border-0 bg-transparent p-0" aria-label="Custom accent colour" />
            Custom
          </label>
        </div>
      </section>
    </div>
  );
}
