import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ClipboardList } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { Label } from "@/shared/ui/label";
import { Switch } from "@/shared/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { useGameWithShallow } from "@/platform/game/store";
import { formatCurrency } from "@/shared/common/formatting";
import type { Horse } from "@/domains/horse/simulation/types";
import { isPlayerOwned } from "@/domains/horse/simulation/ownership";
import { getAvailableTrainingTypes } from "@/domains/facilities/simulation";
import {
  DEFAULT_TRAINING_PLAN,
  FREQUENCY_LABELS,
  INTENSITY_PROFILES,
  type HorseTrainingPlan,
  type TrainingPlanSettings,
  type WorkoutFrequency,
  type WorkoutIntensity,
} from "@/domains/training/model/trainingPlan";
import {
  buildTrainingPlanRows,
  PLAN_STATS,
  type PlanStatCell,
  type TrainingPlanRow,
} from "@/domains/training/simulation/trainingPlanView";
import {
  bestValuePlan,
  compareTrainingPlans,
  mostGainsPlan,
} from "@/domains/training/simulation/trainingPlanComparison";
import { lastWorkoutDays } from "@/domains/training/simulation/workoutLedger";
import { buildForecastAccuracy } from "@/domains/training/simulation/trainingForecastView";
import { TrainingForecastAccuracy } from "@/domains/training/ui/TrainingForecastAccuracy";
import { TrainingPlanComparison } from "@/domains/training/ui/TrainingPlanComparison";

const TITLE = "Training Plan — Workout Frequency & Intensity";
const DESC =
  "Set how often and how hard your horses work out, and see the plan beside each horse's speed, stamina, acceleration and energy.";

const FREQUENCIES = Object.keys(FREQUENCY_LABELS) as WorkoutFrequency[];
const INTENSITIES = Object.keys(INTENSITY_PROFILES) as WorkoutIntensity[];
const STABLE = "stable";

export const Route = createFileRoute("/trainingPlan")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TrainingPlanPage,
});

function label(type: string): string {
  const text = type.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function todayText(row: TrainingPlanRow, planOn: boolean): string {
  const t = row.today;
  if (!planOn) return "Plan is off";
  if (t.ok) return `${label(t.trainingType)} workout next day (${formatCurrency(t.cost)})`;
  switch (t.reason) {
    case "plan_off":
      return "No workouts planned";
    case "unwell":
      return "Resting: injured or unwell";
    case "in_foal":
      return "Resting: in foal";
    case "already_training":
      return "Workout already booked by you";
    case "low_energy":
      return `Resting until energy reaches ${t.needed}`;
    case "race_soon":
      return `Resting for its race on day ${t.raceDay}`;
    case "frequency":
      return `Next workout on day ${t.nextDay}`;
    case "at_ceiling":
      return "At its ceiling for its age";
    case "daily_cap":
      return `Paused: ${formatCurrency(t.remaining)} left in today's training budget`;
    case "cash_reserve":
      return "Paused: cash would fall below $5,000";
    default:
      return "Not in training";
  }
}

function StatBar({ name, cell }: { name: string; cell: PlanStatCell }) {
  const pct = cell.ceiling > 0 ? Math.min(100, (cell.value / cell.ceiling) * 100) : 100;
  const change = cell.change ?? 0;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="uppercase tracking-wide text-muted-foreground">{name}</span>
        <span className="font-mono">
          {cell.value.toFixed(0)}
          <span className="text-muted-foreground"> · cap {cell.ceiling.toFixed(0)}</span>
          {Math.abs(change) >= 0.05 && (
            <span className={change > 0 ? "text-success" : "text-destructive"}>
              {" "}
              {change > 0 ? "+" : "−"}
              {Math.abs(change).toFixed(1)}
            </span>
          )}
        </span>
      </div>
      <div
        className="mt-1 h-1.5 w-full bg-muted"
        role="meter"
        aria-label={`${name} against its ceiling`}
        aria-valuemin={0}
        aria-valuemax={Math.round(cell.ceiling)}
        aria-valuenow={Math.round(cell.value)}
      >
        <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function TrainingPlanPage() {
  const {
    horses,
    races,
    transactions,
    progress,
    forecasts,
    day,
    cash,
    facilities,
    pregnancies,
    saved,
    dailyCap,
    update,
  } = useGameWithShallow((s) => ({
    horses: s.horses,
    races: s.races,
    transactions: s.transactions,
    progress: s.horseDailyProgress,
    forecasts: s.trainingForecasts,
    day: s.day,
    cash: s.cash,
    facilities: s.facilities,
    pregnancies: s.pregnancies,
    saved: s.userSettings?.gameplay?.trainingPlan,
    dailyCap: s.userSettings?.gameplay?.trainingBudget?.dailyCap,
    update: s.updateGameplaySettings,
  }));
  const settings: TrainingPlanSettings = saved ?? DEFAULT_TRAINING_PLAN;
  const save = (next: TrainingPlanSettings) => update({ trainingPlan: next });
  const playerHorses = useMemo(
    () => (Object.values(horses) as Horse[]).filter(isPlayerOwned),
    [horses],
  );

  const rows = useMemo(
    () =>
      buildTrainingPlanRows({
        horses: playerHorses,
        races: Object.values(races ?? {}),
        transactions: transactions ?? [],
        progress: progress ?? {},
        settings,
        day,
        cash: cash ?? 0,
        dailyCap,
        availableTypes: facilities ? getAvailableTrainingTypes(facilities) : [],
        pregnantDamIds: new Set(
          (pregnancies ?? []).filter((p) => !p.resolved).map((p) => p.damId as string),
        ),
      }),
    [
      playerHorses,
      races,
      transactions,
      progress,
      settings,
      day,
      cash,
      dailyCap,
      facilities,
      pregnancies,
    ],
  );
  const weekly = rows.reduce((sum, r) => sum + r.weeklyCost, 0);
  const comparison = useMemo(
    () =>
      compareTrainingPlans({
        horses: playerHorses,
        races: Object.values(races ?? {}),
        day,
        cash: cash ?? 0,
        ...(dailyCap !== null && dailyCap !== undefined ? { dailyCap } : {}),
        lastWorkoutDay: lastWorkoutDays(transactions ?? [], day + 1, 30),
        availableTypes: facilities ? getAvailableTrainingTypes(facilities) : [],
        pregnantDamIds: new Set(
          (pregnancies ?? []).filter((p) => !p.resolved).map((p) => p.damId as string),
        ),
      }),
    [playerHorses, races, day, cash, dailyCap, transactions, facilities, pregnancies],
  );

  const accuracy = useMemo(
    () => buildForecastAccuracy(forecasts, playerHorses, day),
    [forecasts, playerHorses, day],
  );

  const setHorse = (horseId: string, plan: HorseTrainingPlan | null) => {
    const { [horseId]: _removed, ...rest } = settings.horses;
    save({ ...settings, horses: plan ? { ...rest, [horseId]: plan } : rest });
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 font-display text-2xl">
          <ClipboardList className="h-5 w-5 text-primary" /> Training Plan
        </h1>
        <p className="text-sm text-muted-foreground">
          Set how often and how hard your horses work, and see the plan beside their stats. What
          each workout cost and gained is on the{" "}
          <Link to="/workouts" className="text-primary hover:underline">
            Workouts
          </Link>{" "}
          page. Limit automatic workout spending on the{" "}
          <Link to="/trainingBudget" className="text-primary hover:underline">
            Training Budget
          </Link>{" "}
          page.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm uppercase tracking-wide">Stable plan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="min-w-0 space-y-0.5">
              <Label htmlFor="training-plan-on">Follow this plan</Label>
              <p className="text-sm text-muted-foreground">
                {settings.enabled
                  ? "Every horse you own works out to this plan when you advance a day."
                  : "Off. Only horses run by Daily Auto-Entry work out, every day at standard intensity."}
              </p>
            </div>
            <Switch
              id="training-plan-on"
              checked={settings.enabled}
              onCheckedChange={(enabled) => save({ ...settings, enabled })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="stable-frequency">Frequency</Label>
              <Select
                value={settings.stable.frequency}
                onValueChange={(v) =>
                  save({
                    ...settings,
                    stable: { ...settings.stable, frequency: v as WorkoutFrequency },
                  })
                }
              >
                <SelectTrigger id="stable-frequency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FREQUENCIES.map((f) => (
                    <SelectItem key={f} value={f}>
                      {FREQUENCY_LABELS[f]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stable-intensity">Intensity</Label>
              <Select
                value={settings.stable.intensity}
                onValueChange={(v) =>
                  save({
                    ...settings,
                    stable: { ...settings.stable, intensity: v as WorkoutIntensity },
                  })
                }
              >
                <SelectTrigger id="stable-intensity">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INTENSITIES.map((i) => (
                    <SelectItem key={i} value={i}>
                      {INTENSITY_PROFILES[i].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            {INTENSITY_PROFILES[settings.stable.intensity].description} Horses always rest the day
            before and the day of a race, and workouts pause if they would take your cash below
            $5,000
            {dailyCap !== null && dailyCap !== undefined
              ? ` or spend more than ${formatCurrency(dailyCap)} in a day`
              : ""}
            .
          </p>
          <p className="text-sm">
            {rows.length} horse{rows.length === 1 ? "" : "s"} · about{" "}
            <span className="font-mono">{formatCurrency(weekly)}</span> a week if every planned
            workout runs
          </p>
        </CardContent>
      </Card>

      <TrainingPlanComparison
        rows={comparison}
        bestValueLabel={bestValuePlan(comparison)?.label}
        mostGainsLabel={mostGainsPlan(comparison)?.label}
      />

      <TrainingForecastAccuracy summary={accuracy} />

      <Card>
        <CardHeader className="space-y-1">
          <CardTitle className="text-sm uppercase tracking-wide">Your horses</CardTitle>
          <p className="text-sm text-muted-foreground">
            Each stat is shown with its cap, the most workouts can raise it to at the horse's
            current age, and its change over the last seven days.
          </p>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">You have no horses in training.</p>
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((row) => (
                <li key={row.horseId} className="space-y-3 py-4 first:pt-0 last:pb-0">
                  <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to="/stable/$horseId"
                          params={{ horseId: row.horseId }}
                          className="font-medium hover:text-primary hover:underline"
                        >
                          {row.horseName}
                        </Link>
                        {row.custom && <Badge variant="outline">Own plan</Badge>}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {todayText(row, settings.enabled)} · Energy {Math.round(row.energy)}
                        {row.lastWorkoutDay !== undefined &&
                          ` · Last workout day ${row.lastWorkoutDay}`}
                        {row.weeklyCost > 0 && ` · about ${formatCurrency(row.weeklyCost)} a week`}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 lg:w-80">
                      <Select
                        value={row.custom ? row.plan.frequency : STABLE}
                        onValueChange={(v) =>
                          setHorse(
                            row.horseId,
                            v === STABLE
                              ? null
                              : { frequency: v as WorkoutFrequency, intensity: row.plan.intensity },
                          )
                        }
                      >
                        <SelectTrigger aria-label={`Frequency for ${row.horseName}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={STABLE}>Stable plan</SelectItem>
                          {FREQUENCIES.map((f) => (
                            <SelectItem key={f} value={f}>
                              {FREQUENCY_LABELS[f]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select
                        value={row.plan.intensity}
                        onValueChange={(v) =>
                          setHorse(row.horseId, {
                            frequency: row.plan.frequency,
                            intensity: v as WorkoutIntensity,
                          })
                        }
                      >
                        <SelectTrigger aria-label={`Intensity for ${row.horseName}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {INTENSITIES.map((i) => (
                            <SelectItem key={i} value={i}>
                              {INTENSITY_PROFILES[i].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {PLAN_STATS.map((stat) => (
                      <StatBar key={stat} name={label(stat)} cell={row.stats[stat]} />
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
