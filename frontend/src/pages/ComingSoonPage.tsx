import { Link } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Mascot } from "../components/ui/Mascot";

export function ComingSoonPage({ title, sprint, blurb }: { title: string; sprint: string; blurb: string }) {
  return (
    <div className="grid place-items-center px-4 py-16">
      <div className="sm-card max-w-md bg-cream p-8 text-center">
        <Mascot size={72} className="mx-auto" />
        <span className="mt-4 inline-block rounded-full border-[1.5px] border-line bg-surface px-3 py-1 text-xs font-semibold">{sprint}</span>
        <h2 className="mt-3 font-display text-2xl font-bold">{title}</h2>
        <p className="mt-2 text-sm text-muted">{blurb}</p>
        <Link to="/dashboard" className="mt-6 inline-block"><Button variant="outline">Back to dashboard</Button></Link>
      </div>
    </div>
  );
}
