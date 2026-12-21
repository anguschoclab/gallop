/**
 * trainingForecastView.ts - Sets each horse's real stat change beside what
 * its seven-day projections expected, with the races run in each window.
 */

import type { Horse } from "@/platform/game/types";
import { isPlayerOwned } from "@/domains/horse/simulation/ownership";
import {
  forecastTotal,
  type ForecastStats,
  type TrainingForecastLog,
} from "@/domains/training/model/trainingForecast";

/** A gap this small (in stat points) counts as matching the projection. */
export const FORECAST_ON_TRACK_MARGIN = 0.5;

export type ForecastVerdict = "ahead" | "on_track" | "behind";

export interface ForecastRaceStart {
  day: number;
  raceName: string;
  position: number;
  fieldSize?: number;
}

export interface ForecastWindowRow {
  startDay: number;
  endDay: number;
  planLabel: string;
  projected: ForecastStats;
  projectedTotal: number;
  /** Real change: final for finished windows, so far for the running one. */
  actual: ForecastStats;
  actualTotal: number;
  /** Real minus projected, finished windows only. */
  difference?: number;
  complete: boolean;
  workouts: number;
  spend: number;
  races: ForecastRaceStart[];
}

export interface HorseForecastAccuracy {
  horseId: string;
  horseName: string;
  /** Newest window first. */
  windows: ForecastWindowRow[];
  completedWindows: number;
  /** Races run inside finished windows. */
  races: number;
  projectedTotal: number;
  actualTotal: number;
  difference: number;
  verdict?: ForecastVerdict;
}

export interface ForecastAccuracySummary {
  horses: HorseForecastAccuracy[];
  completedWindows: number;
  races: number;
  projectedTotal: number;
  actualTotal: number;
  difference: number;
  verdict?: ForecastVerdict;
}

const r1 = (n: number): number => Math.round(n * 10) / 10;

export function forecastVerdict(difference: number): ForecastVerdict {
  if (difference > FORECAST_ON_TRACK_MARGIN) return "ahead";
  if (difference < -FORECAST_ON_TRACK_MARGIN) return "behind";
  return "on_track";
}

/**
 * Compare recorded projections with real stat changes for the player's horses.
 * @param log - Recorded forecast windows
 * @param horses - Horses in the game
 * @param day - Current game day
 */
export function buildForecastAccuracy(
  log: TrainingForecastLog | undefined,
  horses: readonly Horse[],
  day: number,
): ForecastAccuracySummary {
  const rows: HorseForecastAccuracy[] = [];
  for (const horse of horses) {
    const records = log?.[horse.id];
    if (!records || records.length === 0 || !isPlayerOwned(horse)) continue;
    const windows = records.map((record): ForecastWindowRow => {
      const complete = record.actual !== undefined;
      const actual: ForecastStats = record.actual ?? {
        speed: r1(horse.stats.speed - record.baseline.speed),
        stamina: r1(horse.stats.stamina - record.baseline.stamina),
        acceleration: r1(horse.stats.acceleration - record.baseline.acceleration),
      };
      const projectedTotal = r1(forecastTotal(record.projected));
      const actualTotal = r1(forecastTotal(actual));
      const races = (horse.raceHistory ?? [])
        .filter(
          (r) => r.day > record.startDay && r.day <= Math.min(record.endDay, day) && !r.offscreen,
        )
        .map((r): ForecastRaceStart => ({
          day: r.day,
          raceName: r.raceName,
          position: r.position,
          ...(r.fieldSize !== undefined ? { fieldSize: r.fieldSize } : {}),
        }))
        .sort((a, b) => a.day - b.day);
      return {
        startDay: record.startDay,
        endDay: record.endDay,
        planLabel: record.planLabel,
        projected: record.projected,
        projectedTotal,
        actual,
        actualTotal,
        ...(complete ? { difference: r1(actualTotal - projectedTotal) } : {}),
        complete,
        workouts: record.workouts,
        spend: record.spend,
        races,
      };
    });
    const done = windows.filter((w) => w.complete);
    const projectedTotal = r1(done.reduce((sum, w) => sum + w.projectedTotal, 0));
    const actualTotal = r1(done.reduce((sum, w) => sum + w.actualTotal, 0));
    const difference = r1(actualTotal - projectedTotal);
    rows.push({
      horseId: horse.id,
      horseName: horse.name,
      windows: [...windows].reverse(),
      completedWindows: done.length,
      races: done.reduce((sum, w) => sum + w.races.length, 0),
      projectedTotal,
      actualTotal,
      difference,
      ...(done.length > 0 ? { verdict: forecastVerdict(difference / done.length) } : {}),
    });
  }
  rows.sort((a, b) => a.horseName.localeCompare(b.horseName));

  const completedWindows = rows.reduce((sum, r) => sum + r.completedWindows, 0);
  const projectedTotal = r1(rows.reduce((sum, r) => sum + r.projectedTotal, 0));
  const actualTotal = r1(rows.reduce((sum, r) => sum + r.actualTotal, 0));
  const difference = r1(actualTotal - projectedTotal);
  return {
    horses: rows,
    completedWindows,
    races: rows.reduce((sum, r) => sum + r.races, 0),
    projectedTotal,
    actualTotal,
    difference,
    ...(completedWindows > 0 ? { verdict: forecastVerdict(difference / completedWindows) } : {}),
  };
}
