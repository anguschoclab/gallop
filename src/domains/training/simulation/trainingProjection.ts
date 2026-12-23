/**
 * Read-only Training Plan forecasts. Real workouts still use the seeded
 * training-resolution RNG; these projections use expected gains so plan
 * choices can be compared without changing the world.
 */

import type { Horse, Race } from "@/platform/game/types";
import {
  assessAutoTraining,
  type AutoTrainingAssessment,
} from "@/domains/campaign/simulation/autoTraining";
import { TRAINING_ENERGY_MAP } from "@/shared/constants/workoutConstants";
import type { HorseTrainingPlan } from "@/domains/training/model/trainingPlan";
import {
  PLANNED_STATS,
  WORKOUT_OUTCOMES,
  type PlannedStat,
} from "@/domains/training/model/workoutOutcomes";

export const PROJECTED_DAILY_ENERGY_RECOVERY = 35;

export type ProjectedStats = Record<PlannedStat, number>;

export interface HorseTrainingProjection {
  horseId: string;
  workouts: number;
  spend: number;
  gains: ProjectedStats;
  stats: ProjectedStats;
  energy: number;
}

export interface StableTrainingProjection {
  days: number;
  workouts: number;
  spend: number;
  gains: ProjectedStats;
  costPerPoint?: number;
  horses: Record<string, HorseTrainingProjection>;
  /** Snapshots captured on each horse's race day, keyed `${horseId}:${day}`. */
  raceDays: Record<string, HorseTrainingProjection>;
}

export interface TrainingProjectionInput {
  horses: readonly Horse[];
  races: readonly Race[];
  day: number;
  /** Number of upcoming days to project. */
  days: number;
  cash: number;
  planFor: (horseId: string) => HorseTrainingPlan;
  lastWorkoutDay?: ReadonlyMap<string, number>;
  availableTypes?: readonly string[];
  pregnantDamIds?: ReadonlySet<string>;
  dailyCap?: number;
  /** Race day to capture for a horse. */
  captureDays?: ReadonlyMap<string, number>;
  /** Expected gains by default; bounds assume no gains or every gain succeeds. */
  gainScenario?: "expected" | "minimum" | "maximum";
}

interface WorkingHorse {
  source: Horse;
  stats: ProjectedStats;
  energy: number;
}

export const raceDayKey = (horseId: string, day: number): string => `${horseId}:${day}`;

const zeroStats = (): ProjectedStats => ({ speed: 0, stamina: 0, acceleration: 0 });
const statsOf = (horse: Horse): ProjectedStats => ({
  speed: horse.stats.speed,
  stamina: horse.stats.stamina,
  acceleration: horse.stats.acceleration,
});
const copyProjection = (row: HorseTrainingProjection): HorseTrainingProjection => ({
  ...row,
  gains: { ...row.gains },
  stats: { ...row.stats },
});

function asHorse(working: WorkingHorse): Horse {
  return {
    ...working.source,
    energy: working.energy,
    stats: { ...working.source.stats, ...working.stats },
  };
}

/**
 * Expected stat points from one workout, before applying them to the horse.
 * @param horse - Horse receiving the projected workout
 * @param trainingType - Workout being estimated
 * @param scenario - Expected gains, no gains, or every scheduled gain succeeding
 */
export function estimateWorkoutGains(
  horse: Horse,
  trainingType: string,
  scenario: "expected" | "minimum" | "maximum" = "expected",
): ProjectedStats {
  const result = zeroStats();
  if (scenario === "minimum") return result;
  const profile = WORKOUT_OUTCOMES[trainingType] ?? WORKOUT_OUTCOMES.speed!;
  const ceiling = horse.potential * Math.min(1, horse.age / horse.peakAge);
  const successChance = Math.min(1, Math.max(0, 0.65 * horse.trainability));
  const expectedGain = (stat: PlannedStat | "jumping", bonus: number): number => {
    if (stat === "jumping") return 0;
    const gap = Math.max(0, ceiling - horse.stats[stat]);
    if (gap <= 0) return 0;
    if (scenario === "maximum") return Math.round(Math.min(gap, 2) * bonus);
    const one = Math.round(Math.min(gap, 1) * bonus);
    const two = Math.round(Math.min(gap, 2) * bonus);
    return successChance * (0.8 * one + 0.2 * two);
  };

  if (profile.primary !== "jumping") {
    result[profile.primary] = expectedGain(profile.primary, profile.gainBonus);
  }
  if (profile.secondary) {
    const gap = Math.max(0, ceiling - horse.stats[profile.secondary]);
    result[profile.secondary] =
      scenario === "maximum"
        ? Math.round(Math.min(gap, 1))
        : successChance * 0.4 * Math.round(Math.min(gap, 1));
  }
  return result;
}

function blankProjection(horse: WorkingHorse): HorseTrainingProjection {
  return {
    horseId: horse.source.id,
    workouts: 0,
    spend: 0,
    gains: zeroStats(),
    stats: { ...horse.stats },
    energy: horse.energy,
  };
}

/**
 * Project automatic workouts in stable order, sharing cash and the daily cap
 * exactly as the day's automatic workout planner does.
 * @param input - Horses, plan, races, cash and daily cap to project
 */
export function projectStableTraining(input: TrainingProjectionInput): StableTrainingProjection {
  const days = Math.max(0, Math.floor(input.days));
  const races = [...input.races];
  const working = new Map<string, WorkingHorse>(
    input.horses.map((horse) => [
      horse.id,
      { source: horse, stats: statsOf(horse), energy: horse.energy },
    ]),
  );
  const totals = new Map<string, HorseTrainingProjection>(
    [...working].map(([id, horse]) => [id, blankProjection(horse)]),
  );
  const last = new Map(input.lastWorkoutDay);
  const raceDays: Record<string, HorseTrainingProjection> = {};
  const allowed = input.availableTypes;
  let cash = input.cash;
  let totalSpend = 0;
  let totalWorkouts = 0;
  const totalGains = zeroStats();

  for (const [horseId, row] of totals) {
    if (input.captureDays?.get(horseId) === input.day) {
      raceDays[raceDayKey(horseId, input.day)] = copyProjection(row);
    }
  }

  for (let offset = 1; offset <= days; offset += 1) {
    const day = input.day + offset;
    let capRemaining = input.dailyCap ?? Number.POSITIVE_INFINITY;

    for (const horse of working.values()) {
      horse.energy = Math.min(
        100,
        horse.energy + PROJECTED_DAILY_ENERGY_RECOVERY * (horse.source.recoveryRate || 1),
      );
    }

    for (const [horseId, horse] of working) {
      const assessment: AutoTrainingAssessment = assessAutoTraining(
        asHorse(horse),
        {
          races,
          day,
          cash,
          planFor: input.planFor,
          lastWorkoutDay: last,
          dailyCapRemaining: capRemaining,
          ...(allowed ? { availableTypes: allowed } : {}),
          ...(input.pregnantDamIds ? { pregnantDamIds: input.pregnantDamIds } : {}),
        },
        cash,
      );
      const row = totals.get(horseId);
      if (!row) continue;
      row.energy = horse.energy;

      if (assessment.ok) {
        const gains = estimateWorkoutGains(
          asHorse(horse),
          assessment.trainingType,
          input.gainScenario,
        );
        const ceiling =
          horse.source.potential * Math.min(1, horse.source.age / horse.source.peakAge);
        for (const stat of PLANNED_STATS) {
          const applied = Math.min(Math.max(0, ceiling - horse.stats[stat]), gains[stat]);
          horse.stats[stat] += applied;
          row.gains[stat] += applied;
          totalGains[stat] += applied;
        }
        horse.energy = Math.max(
          0,
          horse.energy + (TRAINING_ENERGY_MAP[assessment.trainingType] ?? -18),
        );
        cash -= assessment.cost;
        capRemaining -= assessment.cost;
        last.set(horseId, day);
        row.workouts += 1;
        row.spend += assessment.cost;
        totalSpend += assessment.cost;
        totalWorkouts += 1;
      }

      row.stats = { ...horse.stats };
      row.energy = horse.energy;
      if (input.captureDays?.get(horseId) === day) {
        raceDays[`${horseId}:${day}`] = copyProjection(row);
      }
    }
  }

  const gain = totalGains.speed + totalGains.stamina + totalGains.acceleration;
  return {
    days,
    workouts: totalWorkouts,
    spend: totalSpend,
    gains: totalGains,
    ...(gain > 0 ? { costPerPoint: totalSpend / gain } : {}),
    horses: Object.fromEntries([...totals].map(([id, row]) => [id, copyProjection(row)])),
    raceDays,
  };
}
