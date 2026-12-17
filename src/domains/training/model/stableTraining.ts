/**
 * stableTraining.ts - Running training totals per stable (the player's and
 * every rival's): workouts paid for, what they cost and the stat points gained.
 */

export interface StableTrainingTotals {
  workouts: number;
  spend: number;
  /** Stat points gained from those workouts. */
  gain: number;
}

/** Keyed by stable id; the player's stable uses the player owner id. */
export type StableTrainingTally = Record<string, StableTrainingTotals>;

export const EMPTY_TRAINING_TOTALS: StableTrainingTotals = { workouts: 0, spend: 0, gain: 0 };

/**
 * A new tally with one paid workout added for a stable.
 * @param tally - The tally so far
 * @param stableKey - Stable id, or the player owner id
 * @param spend - What the workout cost
 * @param gain - Stat points it gained
 */
export function addWorkout(
  tally: StableTrainingTally,
  stableKey: string,
  spend: number,
  gain: number,
): StableTrainingTally {
  const prev = tally[stableKey] ?? EMPTY_TRAINING_TOTALS;
  return {
    ...tally,
    [stableKey]: {
      workouts: prev.workouts + 1,
      spend: prev.spend + spend,
      gain: prev.gain + gain,
    },
  };
}

/**
 * Spend per stat point gained, or null before any point is gained.
 * @param totals - A stable's training totals
 */
export function trainingCostPerPoint(totals: StableTrainingTotals | undefined): number | null {
  return totals && totals.gain > 0 ? totals.spend / totals.gain : null;
}
