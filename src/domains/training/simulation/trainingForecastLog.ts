/**
 * trainingForecastLog.ts - Records a seven-day projection for each trained
 * horse, then settles it against the horse's real stats when the week ends.
 * Pure and deterministic: projections use expected gains, never the RNG.
 */

import type { Horse, Race } from "@/platform/game/types";
import { isPlayerOwned } from "@/domains/horse/simulation/ownership";
import {
  DEFAULT_HORSE_PLAN,
  FREQUENCY_LABELS,
  INTENSITY_PROFILES,
  type HorseTrainingPlan,
} from "@/domains/training/model/trainingPlan";
import {
  TRAINING_FORECAST_DAYS,
  TRAINING_FORECAST_MAX_WINDOWS,
  type ForecastStats,
  type TrainingForecastLog,
  type TrainingForecastRecord,
} from "@/domains/training/model/trainingForecast";
import { projectStableTraining } from "@/domains/training/simulation/trainingProjection";

export interface TrainingForecastInput {
  /** Every horse in the world; only the player's are tracked. */
  horses: readonly Horse[];
  races: readonly Race[];
  /** The day that has just finished. */
  day: number;
  cash: number;
  /** Horses the stable trains automatically right now. */
  trainedHorseIds: ReadonlySet<string>;
  /** Each horse's plan; the default daily plan when absent. */
  planFor?: (horseId: string) => HorseTrainingPlan;
  lastWorkoutDay?: ReadonlyMap<string, number>;
  availableTypes?: readonly string[];
  pregnantDamIds?: ReadonlySet<string>;
  dailyCap?: number | null;
}

const r1 = (n: number): number => Math.round(n * 10) / 10;
const statsOf = (horse: Horse): ForecastStats => ({
  speed: horse.stats.speed,
  stamina: horse.stats.stamina,
  acceleration: horse.stats.acceleration,
});

export function planLabel(plan: HorseTrainingPlan): string {
  return `${FREQUENCY_LABELS[plan.frequency]} · ${INTENSITY_PROFILES[plan.intensity].label}`;
}

/**
 * Settle finished windows with the real stat change and open a new window for
 * every trained horse that has none running.
 * @param log - Forecast windows recorded so far
 * @param input - The stable at the end of the day
 */
export function recordTrainingForecasts(
  log: TrainingForecastLog | undefined,
  input: TrainingForecastInput,
): TrainingForecastLog {
  const { day } = input;
  const next: TrainingForecastLog = {};
  const owned = input.horses.filter(
    (h) => h?.stats && isPlayerOwned(h) && h.lifecycleStatus !== "deceased",
  );

  for (const horse of owned) {
    const records = log?.[horse.id];
    if (!records || records.length === 0) continue;
    const now = statsOf(horse);
    next[horse.id] = records.map((record) =>
      record.actual || record.endDay > day
        ? record
        : {
            ...record,
            actual: {
              speed: r1(now.speed - record.baseline.speed),
              stamina: r1(now.stamina - record.baseline.stamina),
              acceleration: r1(now.acceleration - record.baseline.acceleration),
            },
          },
    );
  }

  const needsWindow = owned.filter(
    (h) =>
      input.trainedHorseIds.has(h.id) &&
      h.lifecycleStatus === "active" &&
      !h.consignedSaleId &&
      !(next[h.id] ?? []).some((record) => !record.actual),
  );
  if (needsWindow.length === 0) return next;

  const planFor = input.planFor ?? (() => DEFAULT_HORSE_PLAN);
  // Project the whole trained stable so cash and the daily cap are shared as
  // they are on a real day, then keep the rows for horses starting a window.
  const projection = projectStableTraining({
    horses: owned.filter((h) => input.trainedHorseIds.has(h.id)),
    races: input.races,
    day,
    days: TRAINING_FORECAST_DAYS,
    cash: input.cash,
    planFor,
    ...(input.lastWorkoutDay ? { lastWorkoutDay: input.lastWorkoutDay } : {}),
    ...(input.availableTypes ? { availableTypes: input.availableTypes } : {}),
    ...(input.pregnantDamIds ? { pregnantDamIds: input.pregnantDamIds } : {}),
    ...(input.dailyCap !== null && input.dailyCap !== undefined
      ? { dailyCap: input.dailyCap }
      : {}),
  });

  for (const horse of needsWindow) {
    const row = projection.horses[horse.id];
    if (!row) continue;
    const record: TrainingForecastRecord = {
      startDay: day,
      endDay: day + TRAINING_FORECAST_DAYS,
      planLabel: planLabel(planFor(horse.id)),
      baseline: statsOf(horse),
      projected: {
        speed: r1(row.gains.speed),
        stamina: r1(row.gains.stamina),
        acceleration: r1(row.gains.acceleration),
      },
      workouts: row.workouts,
      spend: row.spend,
    };
    next[horse.id] = [...(next[horse.id] ?? []), record].slice(-TRAINING_FORECAST_MAX_WINDOWS);
  }
  return next;
}
