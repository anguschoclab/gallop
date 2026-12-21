/**
 * StableProgressOverview.tsx - Counts of the player's horses that are
 * improving, stalled or declining over the last week, with their names.
 */
import { Link } from "@tanstack/react-router";
import { Minus, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { cn } from "@/shared/lib/cn";
import { useProgressOverview } from "@/domains/stable/application/hooks/useProgressOverview";
import type { ProgressHorse } from "@/domains/stable/simulation/progressOverview";

const GROUPS: {
  key: "improving" | "stalled" | "declining";
  label: string;
  icon: LucideIcon;
  tone: string;
}[] = [
  { key: "improving", label: "Improving", icon: TrendingUp, tone: "text-success" },
  { key: "stalled", label: "Stalled", icon: Minus, tone: "text-muted-foreground" },
  { key: "declining", label: "Declining", icon: TrendingDown, tone: "text-destructive" },
];

function HorseList({ horses, tone }: { horses: ProgressHorse[]; tone: string }) {
  if (horses.length === 0) return <p className="text-sm text-muted-foreground">None</p>;
  return (
    <ul className="space-y-1 text-sm">
      {horses.map((horse) => (
        <li key={horse.horseId} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <Link
            to="/stable/$horseId"
            params={{ horseId: horse.horseId }}
            className="truncate hover:text-primary hover:underline"
          >
            {horse.horseName}
          </Link>
          <span className={cn("font-mono", tone)}>
            {horse.change === undefined || Math.abs(horse.change) < 0.05
              ? "0.0"
              : `${horse.change > 0 ? "+" : "−"}${Math.abs(horse.change).toFixed(1)}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function StableProgressOverview() {
  const overview = useProgressOverview();
  if (overview.total === 0) return null;
  return (
    <Card data-testid="stable-progress-overview">
      <CardHeader className="space-y-1">
        <CardTitle className="text-sm uppercase tracking-wide">Progress overview</CardTitle>
        <p className="text-sm text-muted-foreground">
          How each active horse's overall rating moved over the last seven days.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          {GROUPS.map(({ key, label, icon: Icon, tone }) => (
            <section key={key} aria-label={label} className="rounded-md border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-muted-foreground">
                  <Icon className={cn("h-3.5 w-3.5", tone)} aria-hidden /> {label}
                </span>
                <span className={cn("font-mono text-2xl", tone)}>{overview[key].length}</span>
              </div>
              <div className="mt-2">
                <HorseList horses={overview[key]} tone={tone} />
              </div>
            </section>
          ))}
        </div>
        {overview.untracked.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {overview.untracked.length} horse{overview.untracked.length === 1 ? "" : "s"} not
            counted yet — tracking starts the day after{" "}
            {overview.untracked.length === 1 ? "it" : "they"} join
            {overview.untracked.length === 1 ? "s" : ""} the stable:{" "}
            {overview.untracked.map((h) => h.horseName).join(", ")}.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
