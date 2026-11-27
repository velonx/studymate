import clsx from "clsx";
import { ArrowRight, Plus } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Mascot } from "../components/ui/Mascot";
import { usePlanner, usePlanners } from "../features/planner/hooks";
import { pct } from "../features/planner/meta";
import { SyllabusEditor } from "../features/planner/SyllabusEditor";

export function SyllabusPage() {
  const { data: planners, isLoading } = usePlanners();
  const [params, setParams] = useSearchParams();
  const active = planners?.filter((p) => p.status === "active" || p.status === "draft") ?? [];
  const selectedId = params.get("planner") ?? active[0]?.id;
  const { data: planner } = usePlanner(selectedId);

  if (isLoading) return <div className="m-7 h-64 animate-pulse rounded-[1.25rem] bg-panel" />;
  if (!active.length) {
    return (
      <div className="px-4 py-10 sm:px-7">
        <div className="sm-card mx-auto max-w-lg bg-cream p-8 text-center">
          <Mascot size={72} className="mx-auto" />
          <h3 className="mt-4 font-display text-xl font-bold">No syllabus yet</h3>
          <p className="mt-1 text-sm text-muted">Your syllabus lives inside a planner. Create one, then add its subjects and topics.</p>
          <Link to="/planner" className="mt-5 inline-block"><Button><Plus size={16} /> New planner</Button></Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 px-4 py-6 sm:px-7">
      <div>
        <h2 className="font-display text-2xl font-bold lg:hidden">Syllabus</h2>
        <p className="text-sm text-muted">Track what you've covered, subject by subject. Click a circle to move a topic along.</p>
      </div>
      {active.length > 1 && (
        <div role="group" aria-label="Planner" className="flex flex-wrap gap-2">
          {active.map((p) => (
            <button key={p.id} type="button" aria-pressed={p.id === selectedId} onClick={() => setParams({ planner: p.id }, { replace: true })}
              className={clsx("rounded-full border-[1.5px] border-line px-3.5 py-1.5 text-sm", p.id === selectedId ? "bg-sun font-semibold" : "bg-surface hover:bg-panel")}>
              {p.title} <span className="text-muted">· {pct(p.topics_done, p.topics_total)}%</span>
            </button>
          ))}
        </div>
      )}
      {planner && (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm"><b>{planner.title}</b> — {planner.topics_done} of {planner.topics_total} topics complete</p>
            <Link to={`/planner/${planner.id}?tab=schedule`} className="-my-2.5 flex min-h-10 shrink-0 items-center gap-1 text-sm font-semibold hover:underline">Schedule <ArrowRight size={14} /></Link>
          </div>
          <SyllabusEditor planner={planner} />
        </>
      )}
    </div>
  );
}
