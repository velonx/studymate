import clsx from "clsx";
import { Fragment, type ReactNode } from "react";
import { CopyButton } from "./CopyButton";

// Replies are untrusted text. This renders a Markdown subset (headings, **bold**, `code`, code blocks,
// lists, tables, paragraphs) as React elements, so nothing the model writes can inject HTML.
function inline(text: string): ReactNode[] {
  // Models often put <br> in table cells for line breaks. Honour just that tag, as a React element.
  const lines = text.split(/<br\s*\/?>/i);
  // Each line is its own keyed fragment: the pieces inside are numbered from 0 per line.
  if (lines.length > 1) return lines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inlineText(l)}</Fragment>);
  return inlineText(text);
}

function inlineText(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return <code key={i} className="rounded bg-panel px-1 py-0.5 text-[0.85em]">{part.slice(1, -1)}</code>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

const plain = (s: string) => s.replace(/<br\s*\/?>/gi, "; ").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1");

const BULLET = /^\s*[-*•]\s+(.*)/;
const NUMBER = /^\s*\d+[.)]\s+(.*)/;
const HEADING = /^\s{0,3}(#{1,4})\s+(.*)/;
const FENCE = /^\s*```/;
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function cells(line: string): string[] {
  const t = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return t.split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, "|").trim());
}
const isRow = (line: string | undefined) => !!line && line.includes("|") && line.trim().length > 1;
const startsTable = (lines: string[], i: number) => isRow(lines[i]) && lines[i + 1] !== undefined && TABLE_RULE.test(lines[i + 1]) && lines[i + 1].includes("-");
const isBlockStart = (lines: string[], i: number) => BULLET.test(lines[i]) || NUMBER.test(lines[i]) || HEADING.test(lines[i]) || FENCE.test(lines[i]) || startsTable(lines, i);

function Table({ head, align, rows }: { head: string[]; align: ("left" | "center" | "right")[]; rows: string[][] }) {
  // Tab-separated pastes straight into Excel / Google Sheets as real cells.
  const tsv = () => [head, ...rows].map((r) => r.map((c) => plain(c).replace(/[\t\n]/g, " ")).join("\t")).join("\n");
  const cls = (i: number) => clsx("border-[1.5px] border-hairline px-2.5 py-1.5 align-top", align[i] === "right" && "text-right", align[i] === "center" && "text-center");
  return (
    <div className="rounded-xl border-[1.5px] border-line bg-surface">
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Table">
        <table className="w-full min-w-[20rem] border-collapse text-xs sm:text-sm">
          <thead className="bg-panel">
            <tr>{head.map((h, i) => <th key={i} scope="col" className={clsx(cls(i), "font-semibold")}>{inline(h)}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => <tr key={ri}>{head.map((_, i) => <td key={i} className={cls(i)}>{inline(r[i] ?? "")}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
      <div className="flex justify-end border-t-[1.5px] border-hairline px-1 py-0.5"><CopyButton label="Copy table" getText={tsv} /></div>
    </div>
  );
}

export function ChatMarkdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.replace(/\r/g, "").split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = blocks.length;

    if (FENCE.test(line)) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !FENCE.test(lines[i])) code.push(lines[i++]);
      i++; // closing fence (or end of text)
      const body = code.join("\n");
      blocks.push(
        <div key={key} className="rounded-xl border-[1.5px] border-line bg-panel">
          <pre className="overflow-x-auto p-3 text-xs"><code>{body}</code></pre>
          <div className="flex justify-end border-t-[1.5px] border-hairline px-1 py-0.5"><CopyButton label="Copy code" getText={() => body} /></div>
        </div>,
      );
    } else if (startsTable(lines, i)) {
      const head = cells(line);
      const align = cells(lines[i + 1]).map((c) => (c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : "left")) as ("left" | "center" | "right")[];
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && isRow(lines[i]) && !FENCE.test(lines[i])) rows.push(cells(lines[i++]));
      blocks.push(<Table key={key} head={head} align={align} rows={rows} />);
    } else if (HEADING.test(line)) {
      const [, hashes, title] = HEADING.exec(line)!;
      blocks.push(<p key={key} className={clsx("font-display font-bold", hashes.length <= 2 ? "text-base" : "text-sm")}>{inline(title)}</p>);
      i++;
    } else if (BULLET.test(line) || NUMBER.test(line)) {
      const bullet = BULLET.test(line);
      const re = bullet ? BULLET : NUMBER;
      const items: string[] = [];
      while (i < lines.length && re.test(lines[i])) items.push(re.exec(lines[i++])![1]);
      const List = bullet ? "ul" : "ol";
      blocks.push(
        <List key={key} className={bullet ? "list-disc space-y-1 pl-5" : "list-decimal space-y-1 pl-5"}>
          {items.map((it, k) => <li key={k}>{inline(it)}</li>)}
        </List>,
      );
    } else if (!line.trim()) {
      i++;
    } else {
      const para: string[] = [];
      while (i < lines.length && lines[i].trim() && !isBlockStart(lines, i)) para.push(lines[i++]);
      if (!para.length) para.push(lines[i++]); // never stall on an odd line
      blocks.push(<p key={key}>{para.map((l, k) => <Fragment key={k}>{k > 0 && <br />}{inline(l)}</Fragment>)}</p>);
    }
  }
  return <div className="space-y-2 text-sm leading-relaxed">{blocks}</div>;
}
