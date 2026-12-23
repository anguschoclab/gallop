/**
 * StableProgressOverview.tsx - Counts of the player's horses that are
 * improving, stalled or declining over the last week, with their names.
 */
import { Link } from "@tanstack/react-router";
import { Minus, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { cn } from "@/shared/lib/cn";
import { useProgressOverview } from "@/domains/stable/application/hooks/useProgressOverview";
import type {
  HorseStatProgress,
  ProgressHorse,
  ProgressTrend,
} from "@/domains/stable/simulation/progressOverview";
import { PROGRESS_STATS, type ProgressStat } from "@/domains/stable/model/progressStats";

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

const STAT_LABELS: Record<ProgressStat, string> = {
  speed: "Speed",
  stamina: "Stamina",
  acceleration: "Acceleration",
};

const TREND_TONES: Record<ProgressTrend, string> = {
  improving: "text-success",
  stalled: "text-muted-foreground",
  declining: "text-destructive",
  untracked: "text-muted-foreground",
};

function formatChange(change: number | undefined): string {
  if (change === undefined) return "—";
  if (Math.abs(change) < 0.05) return "0.0";
  return `${change > 0 ? "+" : "−"}${Math.abs(change).toFixed(1)}`;
}

function StatProgress({ stat, horses }: { stat: ProgressStat; horses: ProgressHorse[] }) {
  const rows = horses
    .map((horse) => ({ horse, progress: horse.stats[stat] }))
    .sort(
      (a, b) =>
        Math.abs(b.progress.change ?? 0) - Math.abs(a.progress.change ?? 0) ||
        a.horse.horseName.localeCompare(b.horse.horseName),
    );
  const count = (trend: ProgressTrend) => rows.filter((row) => row.progress.trend === trend).length;
  return (
    <section aria-label={`${STAT_LABELS[stat]} progress`} className="rounded-md border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide">{STAT_LABELS[stat]}</h3>
        <div className="flex flex-wrap gap-x-2 text-[10px] text-muted-foreground">
          <span className="text-success">{count("improving")} improving</span>
          <span>{count("stalled")} stalled</span>
          <span className="text-destructive">{count("declining")} declining</span>
        </div>
      </div>
      <ul className="mt-3 space-y-2">
        {rows.map(({ horse, progress }) => (
          <li key={horse.horseId}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-sm">
              <Link
                to="/stable/$horseId"
                params={{ horseId: horse.horseId }}
                className="truncate hover:text-primary hover:underline"
              >
                {horse.horseName}
              </Link>
              <span className={cn("font-mono tabular-nums", TREND_TONES[progress.trend])}>
                {formatChange(progress.change)}
              </span>
            </div>
            <StatProgressCaption stat={stat} progress={progress} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function StatProgressCaption({
  stat,
  progress,
}: {
  stat: ProgressStat;
  progress: HorseStatProgress;
}) {
  const label = progress.trend === "untracked" ? "No earlier snapshot" : progress.trend;
  return (
    <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
      <span>
        {STAT_LABELS[stat]} now {progress.value.toFixed(1)}
      </span>
      <span className="capitalize">{label}</span>
    </div>
  );
}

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
          Overall rating, speed, stamina and acceleration over the last seven days.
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
        <div className="border-t border-border pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide">Progress by stat</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Current value and seven-day change for every active horse.
          </p>
          <div className="mt-3 grid gap-3 lg:grid-cols-3">
            {PROGRESS_STATS.map((stat) => (
              <StatProgress key={stat} stat={stat} horses={overview.horses} />
            ))}
          </div>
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
