/**
 * autoTrainingInsights.ts - Workout and next-race outlook for auto-entered horses.
 *
 * Read-only view model for Race Results. Workout counts come from the cash
 * ledger, seven-day stat changes from daily snapshots, and win chances from
 * the same lightweight field comparison used by head-to-head analysis.
 */

import type { Horse, Race } from "@/platform/game/types";
import type { Transaction } from "@/domains/transactions/model/transactionTypes";
import type { StrategyJournalEntry } from "@/domains/tactics/simulation/strategyJournal";
import {
  recentSnapshots,
  type HorseDailyProgress,
  type HorseDailySnapshot,
} from "@/domains/horse/simulation/dailyProgress";
import { isPlayerOwned } from "@/domains/horse/simulation/ownership";
import { calculateHeadToHeadOdds } from "@/domains/race/simulation/headToHead";

export const AUTO_TRAINING_WINDOW_DAYS = 7;

export type AutoTrainingStatKey = "speed" | "stamina" | "acceleration";

export interface AutoTrainingMetric {
  value: number;
  /** Change from the first daily snapshot in the comparison window. */
  change?: number;
}

export interface NextAutoRaceChance {
  raceId: string;
  raceName: string;
  day: number;
  fieldSize: number;
  /** Field-normalized win probability, from 0 to 1. */
  winPct?: number;
  /** Probability using the horse's stats at the start of the window. */
  winPctBeforeStats?: number;
}

export interface AutoTrainingInsightRow {
  horseId: string;
  horseName: string;
  workouts: number;
  workoutSpend: number;
  stats: Record<AutoTrainingStatKey, AutoTrainingMetric>;
  form: AutoTrainingMetric;
  energy: AutoTrainingMetric;
  nextRace?: NextAutoRaceChance;
}

export interface AutoTrainingInsightsInput {
  horses: Horse[];
  races: Race[];
  journal: StrategyJournalEntry[];
  transactions: Transaction[];
  progress: HorseDailyProgress;
  day: number;
  windowDays?: number;
}

function metric(
  current: number,
  baseline: HorseDailySnapshot | undefined,
  key: "speed" | "stamina" | "acceleration" | "form" | "energy",
): AutoTrainingMetric {
  return baseline ? { value: current, change: current - baseline[key] } : { value: current };
}

function enteredField(race: Race, horses: ReadonlyMap<string, Horse>): Horse[] {
  return race.entries
    .map((entry) => horses.get(entry.horseId))
    .filter((horse): horse is Horse => horse !== undefined);
}

function winPercentage(
  race: Race,
  horseId: string,
  field: Horse[],
  baseline?: HorseDailySnapshot,
): number | undefined {
  const surface = race.surface ?? race.graded?.surface;
  if (!surface || field.length < 2 || !field.some((horse) => horse.id === horseId))
    return undefined;

  const comparisonField = baseline
    ? field.map((horse) =>
        horse.id === horseId
          ? {
              ...horse,
              stats: {
                ...horse.stats,
                speed: baseline.speed,
                stamina: baseline.stamina,
                acceleration: baseline.acceleration,
              },
            }
          : horse,
      )
    : field;

  return calculateHeadToHeadOdds(comparisonField, race.distance, surface).find(
    (result) => result.horseId === horseId,
  )?.winPct;
}

/**
 * Build one training row per currently owned horse with an automatic entry.
 * @param input - Current game data and comparison window
 */
export function buildAutoTrainingInsights(
  input: AutoTrainingInsightsInput,
): AutoTrainingInsightRow[] {
  const { horses, races, journal, transactions, progress, day } = input;
  const windowDays = input.windowDays ?? AUTO_TRAINING_WINDOW_DAYS;
  const fromDay = day - windowDays + 1;
  const horseMap = new Map(horses.map((horse) => [horse.id as string, horse]));
  const raceMap = new Map(races.map((race) => [race.id as string, race]));
  const autoEntries = journal.filter((entry) => entry.autoEntered && entry.raceId);
  const autoHorseIds = new Set(autoEntries.map((entry) => entry.horseId));

  return horses
    .filter(
      (horse) =>
        autoHorseIds.has(horse.id) && isPlayerOwned(horse) && horse.lifecycleStatus !== "deceased",
    )
    .map((horse): AutoTrainingInsightRow => {
      const workouts = transactions.filter(
        (transaction) =>
          transaction.horseId === horse.id &&
          transaction.subcategory === "training" &&
          transaction.day >= fromDay &&
          transaction.day <= day,
      );
      const snapshots = recentSnapshots(progress[horse.id], day, windowDays);
      const baseline = snapshots.length >= 2 ? snapshots[0] : undefined;

      const nextRace = autoEntries
        .filter((entry) => entry.horseId === horse.id)
        .map((entry) => (entry.raceId ? raceMap.get(entry.raceId) : undefined))
        .filter((race): race is Race => race !== undefined)
        .filter(
          (race) =>
            !race.resolved &&
            !race.cancelled &&
            race.day >= day &&
            race.entries.some((entry) => entry.horseId === horse.id),
        )
        .sort((a, b) => a.day - b.day || a.name.localeCompare(b.name))[0];

      let nextRaceInsight: NextAutoRaceChance | undefined;
      if (nextRace) {
        const field = enteredField(nextRace, horseMap);
        const winPct = winPercentage(nextRace, horse.id, field);
        const winPctBeforeStats = baseline
          ? winPercentage(nextRace, horse.id, field, baseline)
          : undefined;
        nextRaceInsight = {
          raceId: nextRace.id,
          raceName: nextRace.name,
          day: nextRace.day,
          fieldSize: field.length,
          ...(winPct !== undefined ? { winPct } : {}),
          ...(winPctBeforeStats !== undefined ? { winPctBeforeStats } : {}),
        };
      }

      return {
        horseId: horse.id,
        horseName: horse.name,
        workouts: workouts.length,
        workoutSpend: workouts.reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0),
        stats: {
          speed: metric(horse.stats.speed, baseline, "speed"),
          stamina: metric(horse.stats.stamina, baseline, "stamina"),
          acceleration: metric(horse.stats.acceleration, baseline, "acceleration"),
        },
        form: metric(horse.form, baseline, "form"),
        energy: metric(horse.energy, baseline, "energy"),
        ...(nextRaceInsight ? { nextRace: nextRaceInsight } : {}),
      };
    })
    .sort((a, b) => a.horseName.localeCompare(b.horseName));
}

/**
 * Win-chance outlook for one horse's next entered race, however it was booked,
 * with the chance it would have had on its stats from the start of the window.
 * @param input - The horse, the world's horses and races, daily snapshots and today
 * @param input.horse
 * @param input.horses
 * @param input.races
 * @param input.progress
 * @param input.day
 * @param input.windowDays
 */
export function projectNextRace(input: {
  horse: Horse;
  horses: Horse[];
  races: Race[];
  progress: HorseDailyProgress;
  day: number;
  windowDays?: number;
}): NextAutoRaceChance | undefined {
  const { horse, horses, races, progress, day } = input;
  const race = races
    .filter(
      (r) =>
        !r.resolved &&
        !r.cancelled &&
        r.day >= day &&
        r.entries.some((entry) => entry.horseId === horse.id),
    )
    .sort((a, b) => a.day - b.day || a.name.localeCompare(b.name))[0];
  if (!race) return undefined;

  const snapshots = recentSnapshots(
    progress[horse.id],
    day,
    input.windowDays ?? AUTO_TRAINING_WINDOW_DAYS,
  );
  const baseline = snapshots.length >= 2 ? snapshots[0] : undefined;
  const field = enteredField(race, new Map(horses.map((h) => [h.id as string, h])));
  const winPct = winPercentage(race, horse.id, field);
  const winPctBeforeStats = baseline ? winPercentage(race, horse.id, field, baseline) : undefined;
  return {
    raceId: race.id,
    raceName: race.name,
    day: race.day,
    fieldSize: field.length,
    ...(winPct !== undefined ? { winPct } : {}),
    ...(winPctBeforeStats !== undefined ? { winPctBeforeStats } : {}),
  };
}
