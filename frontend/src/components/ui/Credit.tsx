/** The copyright and credit line shown in footers. */
export function Credit({ className = "" }: { className?: string }) {
  return (
    <p className={className}>
      © {new Date().getFullYear()} StudyMate. Developed and maintained by{" "}
      <a href="https://velonx.in" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2 hover:text-ink">Velonx</a>.
    </p>
  );
}
