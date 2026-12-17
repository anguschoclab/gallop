import { Link } from "@tanstack/react-router";
import { Dumbbell } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Hint } from "@/shared/ui/Hint";
import { formatCurrency } from "@/shared/common/formatting";
import type {
  AutoTrainingInsightRow,
  AutoTrainingMetric,
} from "@/domains/race/simulation/autoTrainingInsights";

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

function ChanceChange({ row }: { row: AutoTrainingInsightRow }) {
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

/** Seven-day workout readout for horses whose races were booked automatically. */
export function AutoTrainingInsights({ rows }: { rows: AutoTrainingInsightRow[] }) {
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <CardTitle className="flex items-center gap-2 text-sm uppercase tracking-wide">
            <Dumbbell className="h-4 w-4 text-primary" /> Auto-entry training
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Seven-day workout stats and the projected chance in each horse&apos;s next auto-booked
            race.
          </p>
        </div>
        <Hint content="Win chance compares the currently entered horses using speed, stamina, acceleration, form, distance and surface aptitude. The training effect substitutes the horse's first stat snapshot from the last seven days while holding current form and every other runner constant. It is an estimate, not a guaranteed finish. Workout totals include automatic and manual training.">
          <button type="button" className="w-fit text-xs text-primary hover:underline">
            How training affects the chance
          </button>
        </Hint>
      </CardHeader>
      <CardContent className="space-y-3">
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No auto-entered horses to show. Turn on Daily Auto-Entry and advance a day to start
            their workout record.
          </p>
        ) : (
          rows.map((row) => (
            <article key={row.horseId} className="rounded-lg border border-border p-4">
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to="/stable/$horseId"
                      params={{ horseId: row.horseId }}
                      className="font-semibold text-primary hover:underline"
                    >
                      {row.horseName}
                    </Link>
                    <Badge variant="outline">Auto-entered</Badge>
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
                        Next auto-booked race
                      </div>
                      <div className="mt-1 text-sm font-semibold">{row.nextRace.raceName}</div>
                      <div className="text-xs text-muted-foreground">
                        Day {row.nextRace.day} · {row.nextRace.fieldSize} known{" "}
                        {row.nextRace.fieldSize === 1 ? "runner" : "runners"}
                      </div>
                      <div className="mt-3 font-mono text-2xl tabular-nums">
                        {row.nextRace.winPct === undefined
                          ? "—"
                          : `${(row.nextRace.winPct * 100).toFixed(1)}%`}
                      </div>
                      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        Projected win chance
                      </div>
                      <div className="mt-2">
                        <ChanceChange row={row} />
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No upcoming auto-booked race. A win chance appears when automatic entry books
                      the next start.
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
