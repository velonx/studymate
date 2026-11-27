import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Mascot } from "../components/ui/Mascot";
import { usePlanners } from "../features/planner/hooks";
import { WeekSchedule } from "../features/planner/WeekSchedule";

export function CalendarPage() {
  const { data: planners, isLoading } = usePlanners();
  if (isLoading) return <div className="m-7 h-64 animate-pulse rounded-[1.25rem] bg-panel" />;

  return (
    <div className="space-y-4 px-4 py-6 sm:px-7">
      <div>
        <h2 className="font-display text-2xl font-bold lg:hidden">Calendar</h2>
        <p className="text-sm text-muted">Every study session across your planners. Tick tasks off as you go, or click one to change it.</p>
      </div>
      {planners?.length ? (
        <WeekSchedule planners={planners} />
      ) : (
        <div className="sm-card mx-auto max-w-lg bg-cream p-8 text-center">
          <Mascot size={72} className="mx-auto" />
          <h3 className="mt-4 font-display text-xl font-bold">Nothing to schedule yet</h3>
          <p className="mt-1 text-sm text-muted">Create a planner first — tasks always belong to one.</p>
          <Link to="/planner" className="mt-5 inline-block"><Button><Plus size={16} /> New planner</Button></Link>
        </div>
      )}
    </div>
  );
}
