/**
 * horseContributions.ts - What each of the player's horses brought the stable.
 *
 * Rolls the per-start race results ledger up to one row per horse (starts,
 * wins, prize money, net cash after fees, prestige) and flags horses whose
 * races were booked by automatic entry. Pure; no store access.
 */

import type { Horse } from "@/domains/horse/simulation/types";
import type { Transaction } from "@/domains/transactions/model/transactionTypes";
import type { ReputationEvent } from "@/domains/reputation/model/reputationTypes";
import type { StrategyJournalEntry } from "@/domains/tactics/simulation/strategyJournal";
import { buildRaceResults } from "@/domains/race/simulation/raceResultsLedger";
import { isPlayerOwned } from "@/domains/horse/simulation/ownership";
import { horseMarketValue } from "@/domains/horse/simulation/pricing";

export interface HorseContributionRow {
  horseId: string;
  horseName: string;
  /** True when automatic entry has booked at least one race for this horse. */
  autoEntered: boolean;
  /** Races booked by automatic entry (run or still to come). */
  autoEntries: number;
  starts: number;
  wins: number;
  prize: number;
  /** Prize money minus entry and jockey fees. */
  cashNet: number;
  prestige: number;
  /** Paid workouts on record for this horse. */
  workouts: number;
  /** What those workouts cost. */
  workoutSpend: number;
  /** Stat points they gained (workouts recorded before gains were itemised count as 0). */
  statGain: number;
  /** Cash after race fees and workout costs. */
  cashAfterTraining: number;
  /** Current market value. */
  value: number;
  /** Name and day of the next auto-booked race still to run, if any. */
  nextRace?: { name: string; day: number };
}

export interface HorseContributionsInput {
  horses: Horse[];
  transactions: Transaction[];
  reputationEvents: ReputationEvent[];
  journal: StrategyJournalEntry[];
  day: number;
}

/**
 * One row per living player horse, auto-entered horses first, then by cash brought in.
 * @param input
 */
export function computeHorseContributions(input: HorseContributionsInput): HorseContributionRow[] {
  const { horses, transactions, reputationEvents, journal, day } = input;
  const rows = new Map<string, HorseContributionRow>();
  for (const h of horses) {
    if (!isPlayerOwned(h) || h.lifecycleStatus === "deceased") continue;
    rows.set(h.id, {
      horseId: h.id,
      horseName: h.name,
      autoEntered: false,
      autoEntries: 0,
      starts: 0,
      wins: 0,
      prize: 0,
      cashNet: 0,
      prestige: 0,
      workouts: 0,
      workoutSpend: 0,
      statGain: 0,
      cashAfterTraining: 0,
      value: horseMarketValue(h, horses),
    });
  }

  for (const r of buildRaceResults({ horses, transactions, reputationEvents })) {
    const row = rows.get(r.horseId);
    if (!row) continue;
    row.starts += 1;
    if (r.position === 1) row.wins += 1;
    row.prize += r.prize;
    row.cashNet += r.cashNet;
    row.prestige += r.prestige;
  }

  for (const t of transactions) {
    if (t.subcategory !== "training" || t.amount >= 0 || !t.horseId) continue;
    const row = rows.get(t.horseId);
    if (!row) continue;
    row.workouts += 1;
    row.workoutSpend += -t.amount;
    for (const g of Object.values(t.workout?.gains ?? {})) row.statGain += g;
  }
  for (const row of rows.values()) row.cashAfterTraining = row.cashNet - row.workoutSpend;

  for (const e of journal) {
    if (!e.autoEntered) continue;
    const row = rows.get(e.horseId);
    if (!row) continue;
    row.autoEntered = true;
    row.autoEntries += 1;
    if (!e.result && e.raceName && e.raceDay !== undefined && e.raceDay >= day) {
      if (!row.nextRace || e.raceDay < row.nextRace.day) {
        row.nextRace = { name: e.raceName, day: e.raceDay };
      }
    }
  }

  return [...rows.values()].sort(
    (a, b) =>
      Number(b.autoEntered) - Number(a.autoEntered) ||
      b.cashNet - a.cashNet ||
      a.horseName.localeCompare(b.horseName),
  );
}
