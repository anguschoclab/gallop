import type { Horse, Race } from "@/platform/game/types";
import type { Transaction } from "@/domains/transactions/model/transactionTypes";
import {
  assessAutoTraining,
  AUTO_TRAIN_CASH_RESERVE,
  type AutoTrainingAssessment,
} from "@/domains/campaign/simulation/autoTraining";
import {
  DEFAULT_HORSE_PLAN,
  resolveHorsePlan,
  type HorseTrainingPlan,
  type TrainingPlanSettings,
} from "@/domains/training/model/trainingPlan";
import { lastWorkoutDays } from "@/domains/training/simulation/workoutLedger";

export interface TrainingBudgetRow {
  horseId: string;
  horseName: string;
  plan: HorseTrainingPlan;
  assessment: AutoTrainingAssessment;
  /** Cash left after this horse and all earlier booked workouts. */
  cashAfter: number;
  /** Daily cap left after this horse and all earlier booked workouts; null means uncapped. */
  capAfter: number | null;
}

export interface TrainingBudgetView {
  nextDay: number;
  dailyCap: number | null;
  reserve: number;
  plannedWorkouts: number;
  plannedSpend: number;
  cashAfter: number;
  capRemaining: number | null;
  rows: TrainingBudgetRow[];
}

export interface TrainingBudgetViewInput {
  /** Only horses eligible for automatic training under the current settings. */
  horses: readonly Horse[];
  races: readonly Race[];
  transactions: readonly Transaction[];
  settings?: TrainingPlanSettings;
  day: number;
  cash: number;
  dailyCap?: number | null;
  availableTypes?: readonly string[];
  pregnantDamIds?: ReadonlySet<string>;
}

/**
 * Sequentially allocates the next day's cash and cap, matching automatic training.
 * @param input - Eligible horses, current plan, cash and daily cap
 */
export function buildTrainingBudgetView(input: TrainingBudgetViewInput): TrainingBudgetView {
  const nextDay = input.day + 1;
  const dailyCap = input.dailyCap ?? null;
  const last = lastWorkoutDays(input.transactions, nextDay, 30);
  const planFor = (horseId: string) =>
    input.settings?.enabled ? resolveHorsePlan(input.settings, horseId) : DEFAULT_HORSE_PLAN;
  let cash = input.cash;
  let capRemaining = dailyCap ?? Number.POSITIVE_INFINITY;
  let plannedWorkouts = 0;
  let plannedSpend = 0;

  const rows = [...input.horses]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((horse): TrainingBudgetRow => {
      const assessment = assessAutoTraining(
        horse,
        {
          races: [...input.races],
          day: nextDay,
          cash,
          planFor,
          lastWorkoutDay: last,
          dailyCapRemaining: capRemaining,
          ...(input.availableTypes ? { availableTypes: input.availableTypes } : {}),
          ...(input.pregnantDamIds ? { pregnantDamIds: input.pregnantDamIds } : {}),
        },
        cash,
      );
      if (assessment.ok) {
        cash -= assessment.cost;
        capRemaining -= assessment.cost;
        plannedWorkouts += 1;
        plannedSpend += assessment.cost;
      }
      return {
        horseId: horse.id,
        horseName: horse.name,
        plan: planFor(horse.id),
        assessment,
        cashAfter: cash,
        capAfter: dailyCap === null ? null : Math.max(0, capRemaining),
      };
    });

  return {
    nextDay,
    dailyCap,
    reserve: AUTO_TRAIN_CASH_RESERVE,
    plannedWorkouts,
    plannedSpend,
    cashAfter: cash,
    capRemaining: dailyCap === null ? null : Math.max(0, capRemaining),
    rows,
  };
}
