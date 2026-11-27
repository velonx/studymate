import { useQueryClient } from "@tanstack/react-query";
import { Download, Smartphone, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { InstallAppButton } from "../../components/InstallAppButton";
import { Button } from "../../components/ui/Button";
import { FormError } from "../../components/ui/Dialog";
import { api } from "../../lib/api";
import { isIOS, isStandalone, useInstallPrompt } from "../../lib/pwa";

type Counts = Record<"planners" | "subjects" | "chapters" | "topics" | "tasks" | "weekly_reviews" | "notes" | "mistakes", number>;
type ImportResult = { dry_run: boolean; counts: Counts; warnings: string[] };
const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

const LABELS: [keyof Counts, string, string][] = [
  ["planners", "planner", "planners"],
  ["subjects", "subject", "subjects"],
  ["chapters", "chapter", "chapters"],
  ["topics", "topic", "topics"],
  ["tasks", "task", "tasks"],
  ["weekly_reviews", "weekly review", "weekly reviews"],
  ["notes", "note", "notes"],
  ["mistakes", "mistake", "mistakes"],
];

function CountList({ counts }: { counts: Counts }) {
  const rows = LABELS.filter(([k]) => counts[k] > 0);
  if (!rows.length) return <p className="text-sm text-muted">Nothing to add.</p>;
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
      {rows.map(([k, one, many]) => <li key={k}><b className="tabular-nums">{counts[k]}</b> {counts[k] === 1 ? one : many}</li>)}
    </ul>
  );
}

export function DataSection() {
  const qc = useQueryClient();
  const { canInstall } = useInstallPrompt();
  const fileRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [payload, setPayload] = useState<unknown>(null);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [done, setDone] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const exportData = async () => {
    setExporting(true);
    setError(null);
    try {
      const data = await api<unknown>("/account/export");
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: `studymate-export-${new Date().toISOString().slice(0, 10)}.json` });
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e as Error);
    } finally {
      setExporting(false);
    }
  };

  const pickFile = async (file: File | undefined) => {
    setError(null);
    setPreview(null);
    setDone(null);
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) return setError(new Error("That file is larger than 2 MB."));
    setBusy(true);
    try {
      const parsed = JSON.parse(await file.text());
      setPayload(parsed);
      setFileName(file.name);
      setPreview(await api<ImportResult>("/account/import?dry_run=true", { method: "POST", body: parsed }));
    } catch (e) {
      setError(e instanceof SyntaxError ? new Error("That file isn't valid JSON. Choose a StudyMate export file.") : (e as Error));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const confirmImport = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await api<ImportResult>("/account/import?dry_run=false", { method: "POST", body: payload });
      setDone(result);
      setPreview(null);
      setPayload(null);
      await qc.invalidateQueries();
    } catch (e) {
      setError(e as Error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="sm-card space-y-4 bg-surface p-5">
        <h2 className="font-display text-lg font-bold">Your data</h2>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-md">
            <p className="font-semibold">Export</p>
            <p className="text-sm text-muted">Download everything you've created (planners, syllabus, tasks, reviews, notes and mistakes) as one JSON file. Your password is never included.</p>
          </div>
          <Button type="button" variant="outline" onClick={exportData} disabled={exporting}><Download size={16} /> {exporting ? "Preparing…" : "Download my data"}</Button>
        </div>
        <hr className="border-hairline" />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-md">
            <p className="font-semibold">Import</p>
            <p className="text-sm text-muted">Add data from a StudyMate export, e.g. from another account. Imported items are added as copies; nothing you already have is changed or replaced.</p>
          </div>
          <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-line bg-surface px-5 text-sm font-semibold shadow-[0_2px_0_var(--line)] hover:bg-panel has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
            <Upload size={16} /> {busy && !preview ? "Reading…" : "Choose file"}
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
          </label>
        </div>

        {preview && (
          <div className="space-y-3 rounded-2xl border-[1.5px] border-line bg-cream p-4" role="status">
            <p className="text-sm"><b>{fileName}</b> will add:</p>
            <CountList counts={preview.counts} />
            {preview.warnings.map((w) => <p key={w} className="text-xs">⚠ {w}</p>)}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => { setPreview(null); setPayload(null); }}>Cancel</Button>
              <Button type="button" size="sm" disabled={busy || !Object.values(preview.counts).some(Boolean)} onClick={confirmImport}>{busy ? "Importing…" : "Import these"}</Button>
            </div>
          </div>
        )}
        {done && (
          <div className="space-y-2 rounded-2xl border-[1.5px] border-line bg-[#d9f5e6] p-4 text-[#1e1e1e]" role="status">
            <p className="text-sm font-semibold">Import complete. Added:</p>
            <CountList counts={done.counts} />
          </div>
        )}
        <FormError error={error} />
      </section>

      {!isStandalone() && (
        <section className="sm-card space-y-2 bg-surface p-5">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Smartphone size={18} /> Install StudyMate</h2>
          <p className="text-sm text-muted">
            Add StudyMate to your home screen to open it like an app. Your plan stays readable offline, and tasks you tick off while offline sync when you reconnect.
          </p>
          {isIOS() ? (
            <p className="text-sm">On iPhone or iPad: tap <b>Share</b>, then <b>Add to Home Screen</b>.</p>
          ) : canInstall ? (
            <InstallAppButton className="h-11 rounded-full border-[1.5px] border-line bg-sun px-5 shadow-[0_2px_0_var(--line)]" />
          ) : (
            <p className="text-sm">Use your browser's menu and choose <b>Install app</b> or <b>Add to Home screen</b>.</p>
          )}
        </section>
      )}
    </>
  );
}
