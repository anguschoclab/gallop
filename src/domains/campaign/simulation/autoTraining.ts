/**
 * autoTraining.ts - Daily workout plan for auto-entered player horses.
 *
 * Auto-entry books races but never trained the horses, so their stats sat flat
 * between starts. This picks at most one workout per horse per day, aimed at
 * the stat furthest below its potential, and backs off around race day.
 */

import type { Horse, Race } from "@/platform/game/types";
import { isPlayerOwned } from "@/domains/horse/simulation/ownership";
import { TRAINING_COST, TRAINING_COST_MAP } from "@/shared/constants/workoutConstants";
import {
  DEFAULT_HORSE_PLAN,
  FREQUENCY_GAP_DAYS,
  INTENSITY_PROFILES,
  type HorseTrainingPlan,
  type WorkoutIntensity,
} from "@/domains/training/model/trainingPlan";

/** A horse only works when it is this fresh, so it stays above the race-entry energy bar. */
export const AUTO_TRAIN_MIN_ENERGY = 70;
/** No workout on race day or the day before. */
export const AUTO_TRAIN_TAPER_DAYS = 1;
/** Cash left untouched by automatic workouts (same reserve as daily auto-entry). */
export const AUTO_TRAIN_CASH_RESERVE = 5000;
/** A stat this close to its ceiling cannot gain a whole point, so it is not worth a workout. */
export const AUTO_TRAIN_MIN_GAP = 0.5;

const TRAINABLE = ["speed", "stamina", "acceleration"] as const;
export type AutoTrainingType = (typeof TRAINABLE)[number];

export interface AutoTrainingInput {
  horses: Horse[];
  races: Race[];
  day: number;
  cash: number;
  /** Horses that already have a workout or rest queued today. */
  alreadyTraining?: ReadonlySet<string>;
  /** Dams currently in foal. */
  pregnantDamIds?: ReadonlySet<string>;
  /** Workouts the stable's facilities allow; empty means the three basics. */
  availableTypes?: readonly string[];
  /** Each horse's frequency and intensity; every day at standard when absent. */
  planFor?: (horseId: string) => HorseTrainingPlan;
  /** Day of each horse's most recent paid workout, for the frequency gap. */
  lastWorkoutDay?: ReadonlyMap<string, number>;
  /** Automatic workout money left in today's cap. Undefined means no daily cap. */
  dailyCapRemaining?: number;
}

export interface AutoTrainingPlan {
  horseId: string;
  horseName: string;
  trainingType: string;
  cost: number;
}

export type AutoTrainingSkip =
  | { reason: "not_eligible" }
  | { reason: "plan_off" }
  | { reason: "unwell" }
  | { reason: "in_foal" }
  | { reason: "already_training" }
  | { reason: "low_energy"; needed: number }
  | { reason: "race_soon"; raceDay: number }
  | { reason: "frequency"; nextDay: number }
  | { reason: "at_ceiling" }
  | { reason: "daily_cap"; remaining: number }
  | { reason: "cash_reserve" };

export type AutoTrainingAssessment =
  { ok: true; trainingType: string; cost: number } | ({ ok: false } & AutoTrainingSkip);

/**
 * Days until the horse's next unresolved race, or null when it has none.
 * @param horseId
 * @param races
 * @param day
 */
function daysToNextRace(horseId: string, races: Race[], day: number): number | null {
  let best: number | null = null;
  for (const race of races) {
    if (race.resolved || race.cancelled || race.day < day) continue;
    if (!race.entries.some((e) => e.horseId === horseId)) continue;
    const gap = race.day - day;
    if (best === null || gap < best) best = gap;
  }
  return best;
}

/**
 * The basic stat furthest below the horse's current ceiling, or null when none has room
 * for a whole point (a smaller gap rounds to no gain, so the workout would be wasted).
 * @param horse
 * @param allowed
 */
export function pickAutoTrainingType(
  horse: Horse,
  allowed: readonly string[] = TRAINABLE,
): AutoTrainingType | null {
  const ageRatio = Math.min(1, horse.age / horse.peakAge);
  const ceiling = horse.potential * ageRatio;
  let best: AutoTrainingType | null = null;
  let bestGap = 0;
  for (const stat of TRAINABLE) {
    if (allowed.length > 0 && !allowed.includes(stat)) continue;
    const gap = ceiling - horse.stats[stat];
    if (gap >= AUTO_TRAIN_MIN_GAP && gap > bestGap) {
      bestGap = gap;
      best = stat;
    }
  }
  return best;
}

/**
 * The workout an intensity uses for a weak stat: its first preferred workout
 * the facilities allow, else the basic workout for that stat.
 * @param stat
 * @param intensity
 * @param allowed
 */
export function workoutForIntensity(
  stat: AutoTrainingType,
  intensity: WorkoutIntensity,
  allowed: readonly string[] = TRAINABLE,
): string {
  return INTENSITY_PROFILES[intensity].preferred[stat].find((t) => allowed.includes(t)) ?? stat;
}

/**
 * Whether a horse works today under its plan, and if not, why.
 * @param horse
 * @param input
 * @param cash - Cash still available after workouts already planned today
 */
export function assessAutoTraining(
  horse: Horse,
  input: Omit<AutoTrainingInput, "horses">,
  cash: number = input.cash,
): AutoTrainingAssessment {
  const { races, day, alreadyTraining, pregnantDamIds, availableTypes } = input;
  if (!isPlayerOwned(horse) || horse.lifecycleStatus !== "active" || horse.consignedSaleId) {
    return { ok: false, reason: "not_eligible" };
  }
  const plan = input.planFor?.(horse.id) ?? DEFAULT_HORSE_PLAN;
  const gapDays = FREQUENCY_GAP_DAYS[plan.frequency];
  if (gapDays === null) return { ok: false, reason: "plan_off" };
  if (horse.activeInjury || (horse.healthStatus && horse.healthStatus !== "healthy")) {
    return { ok: false, reason: "unwell" };
  }
  if (pregnantDamIds?.has(horse.id)) return { ok: false, reason: "in_foal" };
  if (alreadyTraining?.has(horse.id)) return { ok: false, reason: "already_training" };

  const allowed = availableTypes && availableTypes.length > 0 ? availableTypes : TRAINABLE;
  const stat = pickAutoTrainingType(horse, allowed);
  if (!stat) return { ok: false, reason: "at_ceiling" };

  const raceGap = daysToNextRace(horse.id, races, day);
  if (raceGap !== null && raceGap <= AUTO_TRAIN_TAPER_DAYS) {
    return { ok: false, reason: "race_soon", raceDay: day + raceGap };
  }
  const last = input.lastWorkoutDay?.get(horse.id);
  if (last !== undefined && day - last < gapDays) {
    return { ok: false, reason: "frequency", nextDay: last + gapDays };
  }
  const minEnergy = INTENSITY_PROFILES[plan.intensity].minEnergy;
  if (horse.energy < minEnergy) return { ok: false, reason: "low_energy", needed: minEnergy };

  const trainingType = workoutForIntensity(stat, plan.intensity, allowed);
  const cost = TRAINING_COST_MAP[trainingType] ?? TRAINING_COST;
  if (input.dailyCapRemaining !== undefined && cost > input.dailyCapRemaining) {
    return { ok: false, reason: "daily_cap", remaining: Math.max(0, input.dailyCapRemaining) };
  }
  if (cash - cost < AUTO_TRAIN_CASH_RESERVE) return { ok: false, reason: "cash_reserve" };
  return { ok: true, trainingType, cost };
}

/**
 * One workout per eligible player horse for the day, within the cash reserve.
 * @param input
 */
export function planAutoTraining(input: AutoTrainingInput): AutoTrainingPlan[] {
  const plans: AutoTrainingPlan[] = [];
  let cash = input.cash;
  let capRemaining = input.dailyCapRemaining ?? Number.POSITIVE_INFINITY;

  for (const horse of input.horses) {
    const result = assessAutoTraining(horse, { ...input, dailyCapRemaining: capRemaining }, cash);
    if (!result.ok) continue;
    cash -= result.cost;
    capRemaining -= result.cost;
    plans.push({
      horseId: horse.id,
      horseName: horse.name,
      trainingType: result.trainingType,
      cost: result.cost,
    });
  }
  return plans;
}
