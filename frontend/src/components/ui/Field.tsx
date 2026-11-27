import clsx from "clsx";
import { useId, type InputHTMLAttributes, type ReactNode } from "react";

export const inputClass =
  "h-11 w-full rounded-xl border-[1.5px] border-line bg-surface px-3.5 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-accent";

export function Field({ label, hint, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className={clsx("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      <input id={id} className={inputClass} {...props} />
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}
