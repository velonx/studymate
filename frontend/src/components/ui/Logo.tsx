export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-xl font-extrabold tracking-tight ${className}`}>
      <svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="var(--tint-sun)" stroke="var(--line)" strokeWidth="3" />
        <path d="M14 22c8-4 13-4 18 1 5-5 10-5 18-1v24c-8-4-13-4-18 1-5-5-10-5-18-1z" fill="#fff" stroke="#1E1E1E" strokeWidth="3.5" strokeLinejoin="round" />
        <path d="M32 23v24" stroke="#1E1E1E" strokeWidth="3.5" />
      </svg>
      StudyMate
    </span>
  );
}
