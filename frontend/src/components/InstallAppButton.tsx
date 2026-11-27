import clsx from "clsx";
import { Download } from "lucide-react";
import { isStandalone, useInstallPrompt } from "../lib/pwa";

/** Shown only when the browser offers installation and the app isn't installed already. */
export function InstallAppButton({ className, onDone }: { className?: string; onDone?: () => void }) {
  const { canInstall, install } = useInstallPrompt();
  if (!canInstall || isStandalone()) return null;
  return (
    <button type="button" onClick={async () => { await install(); onDone?.(); }} className={clsx("flex items-center gap-3 text-sm font-semibold", className)}>
      <Download size={18} /> Install app
    </button>
  );
}
