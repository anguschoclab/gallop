import { Link } from "@tanstack/react-router";
import { Dumbbell } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { formatCurrency } from "@/shared/common/formatting";
import type { Horse } from "@/platform/game/types";
import { useHorseWorkouts } from "@/domains/horse/application/hooks/useHorseWorkouts";

const HISTORY_LIMIT = 15;

function label(type: string): string {
  const text = type.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function gainsText(gains: Record<string, number>): string {
  return Object.entries(gains)
    .filter(([, g]) => g !== 0)
    .map(([stat, g]) => `${label(stat)} +${g}`)
    .join(", ");
}

function Figure({ name, value }: { name: string; value: string }) {
  return (
    <div>
      <p className="text-[9px] font-mono uppercase tracking-wide text-foreground/40">{name}</p>
      <p className="text-sm font-black tabular-nums text-foreground">{value}</p>
    </div>
  );
}

/** A horse's own training history, what it gained, and its next-race outlook. */
export function HorseWorkoutsSection({ horse }: { horse: Horse }) {
  const { ledger, nextRace } = useHorseWorkouts(horse);
  const { totals, entries } = ledger;
  const lift =
    nextRace?.winPct !== undefined && nextRace.winPctBeforeStats !== undefined
      ? (nextRace.winPct - nextRace.winPctBeforeStats) * 100
      : undefined;

  return (
    <section id="workouts" className="space-y-4">
      <div className="flex items-center gap-2 mb-2">
        <Dumbbell className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-black uppercase tracking-[0.15em] text-foreground">Workouts</h2>
      </div>
      <Card className="bg-slate-900/40 border-white/5 rounded-none shadow-xl">
        <CardHeader className="pb-2 border-b border-white/5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-[10px] font-black uppercase tracking-wide text-foreground/40">
              Training history
            </CardTitle>
            <span className="flex gap-3 text-[10px] font-black uppercase">
              <Link to="/trainingPlan" className="text-primary hover:underline">
                Training plan
              </Link>
              <Link
                to="/workouts"
                search={{ range: "all", horse: horse.id }}
                className="text-primary hover:underline"
              >
                All workouts
              </Link>
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 p-6">
          <div className="flex flex-wrap gap-6">
            <Figure name="Workouts" value={String(totals.workouts)} />
            <Figure name="Spent" value={formatCurrency(totals.spend)} />
            <Figure name="Stat points gained" value={`+${totals.gainTotal}`} />
            <Figure
              name="Cost per point"
              value={totals.costPerPoint !== undefined ? formatCurrency(totals.costPerPoint) : "—"}
            />
          </div>

          <div className="border border-white/5 bg-black/20 p-4">
            <p className="text-[9px] font-mono uppercase tracking-wide text-foreground/40">
              Projected race chance
            </p>
            {!nextRace ? (
              <p className="mt-1 text-sm text-muted-foreground">
                Not entered in an upcoming race. Enter one to see its chance here.
              </p>
            ) : (
              <>
                <p className="mt-1 text-sm">
                  <Link
                    to="/race/$raceId"
                    params={{ raceId: nextRace.raceId }}
                    className="font-bold hover:text-primary hover:underline"
                  >
                    {nextRace.raceName}
                  </Link>{" "}
                  <span className="text-muted-foreground">
                    · day {nextRace.day} · {nextRace.fieldSize} known runner
                    {nextRace.fieldSize === 1 ? "" : "s"}
                  </span>
                </p>
                {nextRace.winPct === undefined ? (
                  <p className="mt-1 text-sm text-muted-foreground">
                    A win chance appears once at least two runners are entered.
                  </p>
                ) : (
                  <p className="mt-1 text-sm">
                    <span className="font-mono text-lg font-black">
                      {(nextRace.winPct * 100).toFixed(1)}%
                    </span>{" "}
                    <span className="text-muted-foreground">to win.</span>{" "}
                    {lift === undefined ? (
                      <span className="text-muted-foreground">
                        Advance another day to measure the effect of training.
                      </span>
                    ) : Math.abs(lift) < 0.05 ? (
                      <span className="text-muted-foreground">
                        No change from the last seven days of stat gains.
                      </span>
                    ) : (
                      <span className={lift > 0 ? "text-success" : "text-destructive"}>
                        {lift > 0 ? "+" : "−"}
                        {Math.abs(lift).toFixed(1)} percentage points from the last seven days of
                        stat changes.
                      </span>
                    )}
                  </p>
                )}
                <p className="mt-2 text-xs text-muted-foreground">
                  An estimate from the entered horses' speed, stamina, acceleration, form, distance
                  and surface, not a guaranteed finish.
                </p>
              </>
            )}
          </div>

          {entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">No paid workouts on record yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm [&_td:not(:first-child)]:pl-3 [&_th:not(:first-child)]:pl-3">
                <thead className="text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2 text-left">Day</th>
                    <th className="text-left">Workout</th>
                    <th className="text-right">Cost</th>
                    <th className="text-left">Gained</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  {entries.slice(0, HISTORY_LIMIT).map((e) => (
                    <tr key={e.id} className="border-t border-white/5">
                      <td className="py-2">{e.day}</td>
                      <td className="font-sans">{label(e.type)}</td>
                      <td className="text-right text-destructive">−{formatCurrency(e.cost)}</td>
                      <td className="font-sans">
                        {!e.itemised ? (
                          <span className="text-muted-foreground">Not recorded</span>
                        ) : e.gainTotal > 0 ? (
                          <span className="text-success">{gainsText(e.gains)}</span>
                        ) : (
                          <span className="text-muted-foreground">No gain</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {entries.length > HISTORY_LIMIT && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Showing the latest {HISTORY_LIMIT} of {entries.length} workouts.
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
