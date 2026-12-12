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

/** A horse only works when it is this fresh, so it stays above the race-entry energy bar. */
export const AUTO_TRAIN_MIN_ENERGY = 70;
/** No workout on race day or the day before. */
export const AUTO_TRAIN_TAPER_DAYS = 1;
/** Cash left untouched by automatic workouts (same reserve as daily auto-entry). */
export const AUTO_TRAIN_CASH_RESERVE = 5000;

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
}

export interface AutoTrainingPlan {
  horseId: string;
  horseName: string;
  trainingType: AutoTrainingType;
  cost: number;
}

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
 * The basic stat furthest below the horse's current ceiling, or null when all are at it.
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
    if (gap > bestGap) {
      bestGap = gap;
      best = stat;
    }
  }
  return best;
}

/**
 * One workout per eligible player horse for the day, within the cash reserve.
 * @param input
 */
export function planAutoTraining(input: AutoTrainingInput): AutoTrainingPlan[] {
  const { horses, races, day, alreadyTraining, pregnantDamIds, availableTypes } = input;
  const plans: AutoTrainingPlan[] = [];
  let cash = input.cash;

  for (const horse of horses) {
    if (!isPlayerOwned(horse)) continue;
    if (horse.lifecycleStatus !== "active") continue;
    if (horse.consignedSaleId || horse.activeInjury) continue;
    if (horse.healthStatus && horse.healthStatus !== "healthy") continue;
    if (alreadyTraining?.has(horse.id) || pregnantDamIds?.has(horse.id)) continue;
    if (horse.energy < AUTO_TRAIN_MIN_ENERGY) continue;

    const gap = daysToNextRace(horse.id, races, day);
    if (gap !== null && gap <= AUTO_TRAIN_TAPER_DAYS) continue;

    const trainingType = pickAutoTrainingType(horse, availableTypes ?? TRAINABLE);
    if (!trainingType) continue;

    const cost = TRAINING_COST_MAP[trainingType] ?? TRAINING_COST;
    if (cash - cost < AUTO_TRAIN_CASH_RESERVE) continue;
    cash -= cost;
    plans.push({ horseId: horse.id, horseName: horse.name, trainingType, cost });
  }
  return plans;
}
