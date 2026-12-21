/**
 * trainingForecast.ts - Saved seven-day Training Plan projections per horse,
 * each later filled in with what the horse's stats really did.
 */

import type { PlannedStat } from "@/domains/training/model/workoutOutcomes";

export const TRAINING_FORECAST_DAYS = 7;
/** Seven-day windows kept per horse (about three months). */
export const TRAINING_FORECAST_MAX_WINDOWS = 12;

export type ForecastStats = Record<PlannedStat, number>;

export interface TrainingForecastRecord {
  /** End of the day the projection was made on. */
  startDay: number;
  /** Day the projection runs to. */
  endDay: number;
  /** The plan the horse was on, in words. */
  planLabel: string;
  /** Stats when the projection was made. */
  baseline: ForecastStats;
  /** Stat points the projection expected by `endDay`. */
  projected: ForecastStats;
  /** Workouts and spend the projection expected. */
  workouts: number;
  spend: number;
  /** Real stat change by `endDay`; absent while the window is still running. */
  actual?: ForecastStats;
}

/** Keyed by horse id, oldest window first. */
export type TrainingForecastLog = Record<string, TrainingForecastRecord[]>;

export const forecastTotal = (stats: ForecastStats): number =>
  stats.speed + stats.stamina + stats.acceleration;
