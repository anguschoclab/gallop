import { Link } from "@tanstack/react-router";
import { Dumbbell } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Hint } from "@/shared/ui/Hint";
import { formatCurrency } from "@/shared/common/formatting";
import type { AutoTrainingMetric } from "@/domains/race/simulation/autoTrainingInsights";
import type { TrainingRaceDayRow } from "@/domains/race/simulation/trainingRaceDayInsights";
import { FREQUENCY_LABELS, INTENSITY_PROFILES } from "@/domains/training/model/trainingPlan";
import { PLANNED_STATS } from "@/domains/training/model/workoutOutcomes";

const number = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));

function MetricChange({ change }: { change?: number }) {
  if (change === undefined) return <span className="text-muted-foreground">No comparison</span>;
  if (Math.abs(change) < 0.05) return <span className="text-muted-foreground">No change</span>;
  return (
    <span className={change > 0 ? "text-success" : "text-destructive"}>
      {change > 0 ? "+" : "−"}
      {number(Math.abs(change))} in 7d
    </span>
  );
}

function WorkoutMetric({
  label,
  metric,
  suffix,
}: {
  label: string;
  metric: AutoTrainingMetric;
  suffix?: string;
}) {
  return (
    <div className="rounded-md bg-muted/30 p-2.5">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 font-mono text-base tabular-nums">
        {number(metric.value)}
        {suffix}
      </div>
      <div className="mt-0.5 text-[10px]">
        <MetricChange change={metric.change} />
      </div>
    </div>
  );
}

function ChanceChange({ row }: { row: TrainingRaceDayRow }) {
  const next = row.nextRace;
  if (!next || next.winPct === undefined) return null;
  if (next.winPctBeforeStats === undefined) {
    return (
      <p className="text-xs text-muted-foreground">
        Advance another day to measure the lift from stat gains.
      </p>
    );
  }
  const change = (next.winPct - next.winPctBeforeStats) * 100;
  if (Math.abs(change) < 0.05) {
    return <p className="text-xs text-muted-foreground">No win-chance lift from stat gains.</p>;
  }
  return (
    <p className={`text-xs font-medium ${change > 0 ? "text-success" : "text-destructive"}`}>
      {change > 0 ? "+" : "−"}
      {Math.abs(change).toFixed(1)} percentage points from 7-day stat gains
    </p>
  );
}

function RaceDayPlan({ row }: { row: TrainingRaceDayRow }) {
  const raceDay = row.nextRace?.raceDay;
  if (!raceDay) {
    return (
      <p className="mt-3 text-xs text-muted-foreground">
        No automatic Training Plan is running for this horse. Its current chance is shown.
      </p>
    );
  }
  const currentChance = raceDay.winPctWithoutPlan;
  const chanceLift =
    raceDay.winPct !== undefined && currentChance !== undefined
      ? (raceDay.winPct - currentChance) * 100
      : undefined;
  return (
    <div className="mt-3 border-t border-primary/20 pt-3">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
        Race-day stats under this plan
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {PLANNED_STATS.map((stat) => {
          const range = raceDay.statRanges[stat];
          return (
            <div key={stat} className="rounded-md bg-background/50 p-2">
              <div className="text-[10px] capitalize text-muted-foreground">{stat}</div>
              <div className="mt-1 font-mono text-xs tabular-nums">
                {range.low.toFixed(1)}–{range.high.toFixed(1)}
              </div>
              <div className="mt-0.5 text-[10px] font-medium">
                Most likely {range.likely.toFixed(1)}
              </div>
              <div className="text-[10px] text-muted-foreground">
                Now {row.stats[stat].value.toFixed(1)}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[10px] text-muted-foreground">
        Range: no projected workout gains to every scheduled gain succeeding.
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        Energy {Math.round(raceDay.energy)}% · {raceDay.workouts} planned{" "}
        {raceDay.workouts === 1 ? "workout" : "workouts"} · {formatCurrency(raceDay.spend)}
      </p>
      {chanceLift !== undefined && (
        <p
          className={`mt-2 text-xs font-medium ${chanceLift > 0 ? "text-success" : chanceLift < 0 ? "text-destructive" : "text-muted-foreground"}`}
        >
          {chanceLift > 0 ? "+" : chanceLift < 0 ? "−" : ""}
          {Math.abs(chanceLift).toFixed(1)} percentage points from this plan before race day
        </p>
      )}
    </div>
  );
}

/** Seven-day training history and a race-day forecast under each horse's current plan. */
export function AutoTrainingInsights({ rows }: { rows: TrainingRaceDayRow[] }) {
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <CardTitle className="flex items-center gap-2 text-sm uppercase tracking-wide">
            <Dumbbell className="h-4 w-4 text-primary" /> Training Plan &amp; race day
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Seven-day training history, then each horse&apos;s race-day stat range, most likely
            value and win chance under your current plan.
          </p>
        </div>
        <Hint content="Race-day projections apply your frequency, intensity, energy floors, race-day taper, current cash and daily budget. Each stat range runs from no projected workout gains to every scheduled gain succeeding; the most likely value uses expected gains. Daily energy recovery is estimated and real workouts use the game's seeded outcomes. Win chance compares the entered horses using speed, stamina, acceleration, form, distance and surface aptitude. The separate seven-day effect substitutes the horse's first stat snapshot while holding current form and every other runner constant. Workout totals include automatic and manual training.">
          <button type="button" className="w-fit text-xs text-primary hover:underline">
            How training affects the chance
          </button>
        </Hint>
      </CardHeader>
      <CardContent className="space-y-3">
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No automatically trained horses to show. Turn on your Training Plan or Daily Auto-Entry,
            then enter a horse in a race.
          </p>
        ) : (
          rows.map((row) => (
            <article key={row.horseId} className="rounded-lg border border-border p-4">
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to="/stable/$horseId"
                      params={{ horseId: row.horseId }}
                      className="font-semibold text-primary hover:underline"
                    >
                      {row.horseName}
                    </Link>
                    <Badge variant="outline">
                      {row.managedBy === "training_plan" ? "Training Plan" : "Auto-entered"}
                    </Badge>
                    <Badge variant="secondary">
                      {FREQUENCY_LABELS[row.plan.frequency]} ·{" "}
                      {INTENSITY_PROFILES[row.plan.intensity].label}
                    </Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
                    <div className="rounded-md bg-muted/30 p-2.5">
                      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        Workouts
                      </div>
                      <div className="mt-1 font-mono text-base tabular-nums">{row.workouts}</div>
                      <div className="mt-0.5 text-[10px] text-muted-foreground">
                        {formatCurrency(row.workoutSpend)} in 7d
                      </div>
                    </div>
                    <WorkoutMetric label="Speed" metric={row.stats.speed} />
                    <WorkoutMetric label="Stamina" metric={row.stats.stamina} />
                    <WorkoutMetric label="Acceleration" metric={row.stats.acceleration} />
                    <WorkoutMetric label="Form" metric={row.form} />
                    <WorkoutMetric label="Energy" metric={row.energy} suffix="%" />
                  </div>
                </div>

                <div className="rounded-md border border-primary/20 bg-primary/5 p-3">
                  {row.nextRace ? (
                    <>
                      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        Next race
                      </div>
                      <div className="mt-1 text-sm font-semibold">{row.nextRace.raceName}</div>
                      <div className="text-xs text-muted-foreground">
                        Day {row.nextRace.day} · {row.nextRace.fieldSize} known{" "}
                        {row.nextRace.fieldSize === 1 ? "runner" : "runners"}
                      </div>
                      <div className="mt-3 font-mono text-2xl tabular-nums">
                        {(row.nextRace.raceDay?.winPct ?? row.nextRace.winPct) === undefined
                          ? "—"
                          : `${((row.nextRace.raceDay?.winPct ?? row.nextRace.winPct)! * 100).toFixed(1)}%`}
                      </div>
                      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        {row.nextRace.raceDay
                          ? "Projected race-day win chance"
                          : "Current win chance"}
                      </div>
                      <RaceDayPlan row={row} />
                      <div className="mt-3 border-t border-primary/20 pt-2">
                        <ChanceChange row={row} />
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No upcoming race. Enter this horse to see its race-day stats and win chance.
                    </p>
                  )}
                </div>
              </div>
            </article>
          ))
        )}
      </CardContent>
    </Card>
  );
}
