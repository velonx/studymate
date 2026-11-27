import clsx from "clsx";
import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "outline" | "ghost" | "danger";
type Size = "md" | "sm" | "icon";

const styles: Record<Variant, string> = {
  primary: "bg-accent text-on-accent border-[1.5px] border-line shadow-[0_2px_0_var(--line)] hover:bg-accent-strong active:translate-y-px active:shadow-none",
  outline: "bg-surface text-ink border-[1.5px] border-line shadow-[0_2px_0_var(--line)] hover:bg-panel active:translate-y-px active:shadow-none",
  ghost: "text-ink hover:bg-panel",
  danger: "bg-[#d9473b] text-white border-[1.5px] border-line shadow-[0_2px_0_var(--line)] hover:bg-[#b93a30] active:translate-y-px active:shadow-none",
};

// Sizes live here rather than in className overrides: two height utilities on one
// element resolve by stylesheet order, not by which was passed last.
const sizes: Record<Size, string> = {
  md: "h-11 px-5",
  sm: "h-9 px-4",
  icon: "h-9 w-9 shrink-0",
};

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return (
    <button
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-full text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60",
        sizes[size],
        styles[variant],
        className,
      )}
      {...props}
    />
  );
}
