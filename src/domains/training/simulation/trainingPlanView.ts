/**
 * trainingPlanView.ts - Sets the stable's workout plan beside each horse's
 * stats: where each stat stands against its current ceiling, what the plan
 * does today, and what it is expected to cost in a week.
 */

import type { Horse, Race } from "@/platform/game/types";
import type { Transaction } from "@/domains/transactions/model/transactionTypes";
import { isPlayerOwned } from "@/domains/horse/simulation/ownership";
import {
  assessAutoTraining,
  pickAutoTrainingType,
  workoutForIntensity,
  type AutoTrainingAssessment,
} from "@/domains/campaign/simulation/autoTraining";
import { recentSnapshots, type HorseDailySnapshot } from "@/domains/horse/simulation/dailyProgress";
import {
  resolveHorsePlan,
  workoutsPerWeek,
  type HorseTrainingPlan,
  type TrainingPlanSettings,
} from "@/domains/training/model/trainingPlan";
import { TRAINING_COST, TRAINING_COST_MAP } from "@/shared/constants/workoutConstants";
import { lastWorkoutDays } from "@/domains/training/simulation/workoutLedger";

export const PLAN_STATS = ["speed", "stamina", "acceleration"] as const;
export type PlanStat = (typeof PLAN_STATS)[number];

export interface PlanStatCell {
  value: number;
  /** The most this stat can reach at the horse's current age. */
  ceiling: number;
  /** Change over the last seven days, when tracked that long. */
  change?: number;
}

export interface TrainingPlanRow {
  horseId: string;
  horseName: string;
  plan: HorseTrainingPlan;
  /** True when the horse has its own plan rather than the stable's. */
  custom: boolean;
  stats: Record<PlanStat, PlanStatCell>;
  energy: number;
  lastWorkoutDay?: number;
  /** The workout the plan would give next, when any stat has room. */
  nextWorkout?: string;
  today: AutoTrainingAssessment;
  /** Expected spend in a week at this frequency on the next workout. */
  weeklyCost: number;
}

export interface TrainingPlanViewInput {
  horses: Horse[];
  races: Race[];
  transactions: readonly Transaction[];
  progress: Readonly<Record<string, HorseDailySnapshot[] | undefined>>;
  settings: TrainingPlanSettings;
  day: number;
  cash: number;
  dailyCap?: number | null;
  availableTypes?: readonly string[];
  pregnantDamIds?: ReadonlySet<string>;
}

export function buildTrainingPlanRows(input: TrainingPlanViewInput): TrainingPlanRow[] {
  const { horses, settings, day, transactions, progress } = input;
  // "Today" on the page is the next day to be played.
  const nextDay = day + 1;
  const last = lastWorkoutDays(transactions, nextDay, 30);
  const planFor = (horseId: string) => resolveHorsePlan(settings, horseId);
  const allowed =
    input.availableTypes && input.availableTypes.length > 0 ? input.availableTypes : PLAN_STATS;

  return horses
    .filter((h) => isPlayerOwned(h) && h.lifecycleStatus === "active" && !h.consignedSaleId)
    .map((horse): TrainingPlanRow => {
      const plan = planFor(horse.id);
      const ceiling = horse.potential * Math.min(1, horse.age / horse.peakAge);
      const baseline = recentSnapshots(progress[horse.id], day, 7)[0];
      const tracked = baseline && baseline.day < day;
      const cell = (stat: PlanStat): PlanStatCell => ({
        value: horse.stats[stat],
        ceiling,
        ...(tracked ? { change: horse.stats[stat] - baseline[stat] } : {}),
      });
      const weakest = pickAutoTrainingType(horse, allowed);
      const nextWorkout = weakest
        ? workoutForIntensity(weakest, plan.intensity, allowed)
        : undefined;
      const lastDay = last.get(horse.id);
      return {
        horseId: horse.id,
        horseName: horse.name,
        plan,
        custom: settings.horses[horse.id] !== undefined,
        stats: {
          speed: cell("speed"),
          stamina: cell("stamina"),
          acceleration: cell("acceleration"),
        },
        energy: horse.energy,
        ...(lastDay !== undefined ? { lastWorkoutDay: lastDay } : {}),
        ...(nextWorkout ? { nextWorkout } : {}),
        today: assessAutoTraining(horse, {
          races: input.races,
          day: nextDay,
          cash: input.cash,
          planFor,
          lastWorkoutDay: last,
          ...(input.dailyCap !== null && input.dailyCap !== undefined
            ? { dailyCapRemaining: input.dailyCap }
            : {}),
          availableTypes: allowed,
          ...(input.pregnantDamIds ? { pregnantDamIds: input.pregnantDamIds } : {}),
        }),
        weeklyCost: nextWorkout
          ? workoutsPerWeek(plan.frequency) * (TRAINING_COST_MAP[nextWorkout] ?? TRAINING_COST)
          : 0,
      };
    })
    .sort((a, b) => a.horseName.localeCompare(b.horseName));
}
