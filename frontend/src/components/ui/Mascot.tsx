/** "Mate", the StudyMate owl. Original artwork, drawn with theme tokens. */
export function Mascot({ size = 56, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="31" fill="var(--tint-sun)" />
      <g stroke="#1E1E1E" strokeWidth="2.4" strokeLinejoin="round">
        <path d="M15 24 L17 9 L27 18 Z" fill="#E8730C" />
        <path d="M49 24 L47 9 L37 18 Z" fill="#E8730C" />
        <ellipse cx="32" cy="37" rx="19" ry="20" fill="#F28C28" />
        <ellipse cx="32" cy="45" rx="10.5" ry="10" fill="#FFE3B8" />
        <circle cx="24.5" cy="31" r="7.5" fill="#fff" />
        <circle cx="39.5" cy="31" r="7.5" fill="#fff" />
        <path d="M29.5 36.5 h5 l-2.5 4 z" fill="#FFC233" />
      </g>
      <circle cx="25.5" cy="31.5" r="3.4" fill="#1E1E1E" />
      <circle cx="38.5" cy="31.5" r="3.4" fill="#1E1E1E" />
      <circle cx="26.6" cy="30.2" r="1.1" fill="#fff" />
      <circle cx="39.6" cy="30.2" r="1.1" fill="#fff" />
      <circle cx="18.5" cy="39" r="2.4" fill="#FF8F8F" opacity=".7" />
      <circle cx="45.5" cy="39" r="2.4" fill="#FF8F8F" opacity=".7" />
    </svg>
  );
}
