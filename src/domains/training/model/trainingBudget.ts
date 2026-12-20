/** Spending limit for automatic workouts. Manual training is never capped here. */
export interface TrainingBudgetSettings {
  /** Most automatic workout spend in one game day; null keeps the legacy uncapped behaviour. */
  dailyCap: number | null;
  /** Daily total committed entry, riding and transport costs; null means uncapped. */
  raceBookingCap?: number | null;
}

export const DEFAULT_TRAINING_BUDGET: TrainingBudgetSettings = { dailyCap: null };

export function normalizeDailyCap(value: number): number | null {
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.floor(value);
}
