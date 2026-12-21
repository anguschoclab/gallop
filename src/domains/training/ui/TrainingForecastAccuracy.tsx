import { Link } from "@tanstack/react-router";
import { Badge } from "@/shared/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Hint } from "@/shared/ui/Hint";
import { cn } from "@/shared/lib/cn";
import type {
  ForecastAccuracySummary,
  ForecastVerdict,
  ForecastWindowRow,
} from "@/domains/training/simulation/trainingForecastView";

const VERDICT_TEXT: Record<ForecastVerdict, string> = {
  ahead: "Ahead of projection",
  on_track: "On projection",
  behind: "Behind projection",
};

const signed = (n: number): string => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(1)}`;
const tone = (n: number): string =>
  n > 0.05 ? "text-success" : n < -0.05 ? "text-destructive" : "text-muted-foreground";

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

function VerdictBadge({ verdict }: { verdict?: ForecastVerdict }) {
  if (!verdict) return <Badge variant="outline">First week still running</Badge>;
  return (
    <Badge
      variant="outline"
      className={cn(
        verdict === "ahead" && "border-success/50 text-success",
        verdict === "behind" && "border-destructive/50 text-destructive",
      )}
    >
      {VERDICT_TEXT[verdict]}
    </Badge>
  );
}

function WindowRow({ row }: { row: ForecastWindowRow }) {
  return (
    <li className="grid gap-x-4 gap-y-1 py-2 text-sm sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
      <div>
        <div className="font-mono">
          Days {row.startDay + 1}–{row.endDay}
        </div>
        <div className="text-xs text-muted-foreground">
          {row.complete ? row.planLabel : `${row.planLabel} · in progress`}
        </div>
      </div>
      <div className="min-w-0 text-muted-foreground">
        {row.races.length === 0 ? (
          <span>No races this week</span>
        ) : (
          <ul>
            {row.races.map((race) => (
              <li key={`${race.day}-${race.raceName}`} className="truncate">
                Day {race.day}: {ordinal(race.position)}
                {race.fieldSize ? ` of ${race.fieldSize}` : ""} · {race.raceName}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="font-mono sm:text-right">
        <span className="text-muted-foreground">Projected </span>
        {signed(row.projectedTotal)}
        <span className="text-muted-foreground"> · {row.complete ? "Real" : "So far"} </span>
        <span className={tone(row.actualTotal)}>{signed(row.actualTotal)}</span>
        {row.difference !== undefined && (
          <span className={cn("ml-2", tone(row.difference))}>({signed(row.difference)})</span>
        )}
      </div>
    </li>
  );
}

export function TrainingForecastAccuracy({ summary }: { summary: ForecastAccuracySummary }) {
  return (
    <Card data-testid="forecast-accuracy">
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="text-sm uppercase tracking-wide">
            Real gains against projections
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Each week a projection is saved for every horse in training, then checked against what
            its speed, stamina and acceleration really did, with the races it ran that week.
          </p>
        </div>
        <Hint content="Projections are the seven-day estimate saved at the start of each week, using the plan, cash and budget at that moment. Real change counts everything that moved the horse's stats that week, including ageing and workouts you booked yourself. A gap of half a point a week or less counts as on projection.">
          <button type="button" className="w-fit text-xs text-primary hover:underline">
            How this is measured
          </button>
        </Hint>
      </CardHeader>
      <CardContent className="space-y-4">
        {summary.horses.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing tracked yet. Turn on this plan or Daily Auto-Entry and advance a day: the first
            projection is saved that night and checked a week later.
          </p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-4">
              {[
                { label: "Weeks checked", value: String(summary.completedWindows) },
                { label: "Races in those weeks", value: String(summary.races) },
                { label: "Projected points", value: signed(summary.projectedTotal) },
                {
                  label: "Real points",
                  value: signed(summary.actualTotal),
                  className: tone(summary.actualTotal),
                },
              ].map((cell) => (
                <div key={cell.label} className="rounded-md border border-border p-3">
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">
                    {cell.label}
                  </div>
                  <div className={cn("mt-1 font-mono text-lg", cell.className)}>{cell.value}</div>
                </div>
              ))}
            </div>
            <ul className="divide-y divide-border">
              {summary.horses.map((horse) => (
                <li key={horse.horseId} className="space-y-1 py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to="/stable/$horseId"
                      params={{ horseId: horse.horseId }}
                      className="font-medium hover:text-primary hover:underline"
                    >
                      {horse.horseName}
                    </Link>
                    <VerdictBadge verdict={horse.verdict} />
                  </div>
                  {horse.completedWindows > 0 && (
                    <p className="text-sm text-muted-foreground">
                      Over {horse.completedWindows} week{horse.completedWindows === 1 ? "" : "s"}{" "}
                      and {horse.races} race{horse.races === 1 ? "" : "s"}: projected{" "}
                      <span className="font-mono">{signed(horse.projectedTotal)}</span>, real{" "}
                      <span className={cn("font-mono", tone(horse.actualTotal))}>
                        {signed(horse.actualTotal)}
                      </span>{" "}
                      (<span className="font-mono">{signed(horse.difference)}</span>)
                    </p>
                  )}
                  <ul className="divide-y divide-border/50">
                    {horse.windows.map((row) => (
                      <WindowRow key={row.startDay} row={row} />
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}
