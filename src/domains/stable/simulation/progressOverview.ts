/**
 * progressOverview.ts - Sorts the player's horses into improving, stalled and
 * declining by how their overall rating moved over the last week.
 */

import type { Horse } from "@/domains/horse/simulation/types";
import { isPlayerOwned } from "@/domains/horse/simulation/ownership";
import { calculateOverallRating } from "@/domains/horse/simulation/stats";
import { recentSnapshots, type HorseDailyProgress } from "@/domains/horse/simulation/dailyProgress";
import type { ProgressStat } from "@/domains/stable/model/progressStats";

export const PROGRESS_WINDOW_DAYS = 7;
/** Smallest overall-rating move that counts as improving or declining. */
export const PROGRESS_MOVE_THRESHOLD = 0.1;

export type ProgressTrend = "improving" | "stalled" | "declining" | "untracked";

export interface HorseStatProgress {
  value: number;
  /** Stat change over the window; absent before tracking starts. */
  change?: number;
  trend: ProgressTrend;
}

export interface ProgressHorse {
  horseId: string;
  horseName: string;
  overall: number;
  /** Overall-rating change over the window; absent before tracking starts. */
  change?: number;
  trend: ProgressTrend;
  stats: Record<ProgressStat, HorseStatProgress>;
}

export interface ProgressOverview {
  total: number;
  horses: ProgressHorse[];
  improving: ProgressHorse[];
  stalled: ProgressHorse[];
  declining: ProgressHorse[];
  untracked: ProgressHorse[];
}

const r1 = (n: number): number => Math.round(n * 10) / 10;

export function progressTrend(change: number | undefined): ProgressTrend {
  if (change === undefined) return "untracked";
  if (change >= PROGRESS_MOVE_THRESHOLD) return "improving";
  if (change <= -PROGRESS_MOVE_THRESHOLD) return "declining";
  return "stalled";
}

/**
 * Count the player's active horses by rating trend over the last week.
 * @param horses - Horses in the game
 * @param progress - Recorded daily snapshots per horse
 * @param day - Current game day
 */
export function buildProgressOverview(
  horses: readonly Horse[],
  progress: HorseDailyProgress | undefined,
  day: number,
): ProgressOverview {
  const overview: ProgressOverview = {
    total: 0,
    horses: [],
    improving: [],
    stalled: [],
    declining: [],
    untracked: [],
  };
  for (const horse of horses) {
    if (!horse?.stats || !isPlayerOwned(horse)) continue;
    if (horse.lifecycleStatus !== "active" || horse.consignedSaleId) continue;
    const overall = r1(calculateOverallRating(horse));
    const baseline = recentSnapshots(progress?.[horse.id], day, PROGRESS_WINDOW_DAYS + 1)[0];
    const hasBaseline = baseline !== undefined && baseline.day < day;
    const change = hasBaseline ? r1(overall - baseline.ovr) : undefined;
    const trend = progressTrend(change);
    const stat = (key: ProgressStat): HorseStatProgress => {
      const statChange = hasBaseline ? r1(horse.stats[key] - baseline[key]) : undefined;
      return {
        value: r1(horse.stats[key]),
        ...(statChange !== undefined ? { change: statChange } : {}),
        trend: progressTrend(statChange),
      };
    };
    const row: ProgressHorse = {
      horseId: horse.id,
      horseName: horse.name,
      overall,
      ...(change !== undefined ? { change } : {}),
      trend,
      stats: {
        speed: stat("speed"),
        stamina: stat("stamina"),
        acceleration: stat("acceleration"),
      },
    };
    overview.horses.push(row);
    overview[trend].push(row);
    overview.total += 1;
  }
  for (const key of ["improving", "stalled", "declining", "untracked"] as const) {
    overview[key].sort(
      (a, b) =>
        Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0) || a.horseName.localeCompare(b.horseName),
    );
  }
  overview.horses.sort((a, b) => a.horseName.localeCompare(b.horseName));
  return overview;
}
