export function Avatar({ name, src, size = 56 }: { name: string; src?: string | null; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
  return (
    <span
      className="inline-grid shrink-0 place-items-center overflow-hidden rounded-full border-2 border-line bg-sky font-display font-bold"
      style={{ width: size, height: size, fontSize: size / 2.6 }}
    >
      {src ? <img src={src} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" /> : initials}
    </span>
  );
}
