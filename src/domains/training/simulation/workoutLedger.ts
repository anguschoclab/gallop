/**
 * workoutLedger.ts - Rolls the money ledger's workout expenses into a per-day,
 * per-horse and per-type view, so the cost of daily training can be read
 * against the rest of the stable's cash movement.
 */

import type { Transaction } from "@/domains/transactions/model/transactionTypes";

export interface WorkoutEntry {
  id: string;
  day: number;
  horseId?: string;
  horseName: string;
  type: string;
  cost: number;
  /** Stat points gained, by stat. Empty when the workout bought no gain. */
  gains: Record<string, number>;
  gainTotal: number;
  energy?: number;
  /** False for workouts recorded before gains were itemised. */
  itemised: boolean;
}

export interface WorkoutDayRow {
  day: number;
  workouts: number;
  spend: number;
  gainTotal: number;
  /** Every other cost the stable paid that day. */
  otherExpenses: number;
  income: number;
  /** All cash in minus all cash out that day, workouts included. */
  net: number;
  /** What the day's net would have been with no workouts. */
  netWithoutWorkouts: number;
}

export interface WorkoutHorseRow {
  horseId: string;
  horseName: string;
  workouts: number;
  spend: number;
  gainTotal: number;
  costPerPoint?: number;
  lastDay: number;
}

export interface WorkoutTypeRow {
  type: string;
  workouts: number;
  spend: number;
  gainTotal: number;
  costPerPoint?: number;
}

export interface WorkoutTotals {
  workouts: number;
  spend: number;
  gainTotal: number;
  /** Spend per stat point, over itemised workouts only. */
  costPerPoint?: number;
  avgPerDay: number;
  /** Workout spend as a share (0-1) of all money paid out in the range. */
  shareOfExpenses: number;
  income: number;
  net: number;
  netWithoutWorkouts: number;
}

export interface WorkoutLedger {
  /** Newest first. */
  entries: WorkoutEntry[];
  /** Days with at least one workout, newest first. */
  days: WorkoutDayRow[];
  /** Highest spend first. */
  horses: WorkoutHorseRow[];
  /** Highest spend first. */
  types: WorkoutTypeRow[];
  totals: WorkoutTotals;
}

export interface WorkoutLedgerInput {
  transactions: readonly Transaction[];
  horses: Readonly<Record<string, { name: string } | undefined>>;
  fromDay: number;
  toDay: number;
  /** Limit workouts to one horse. Other costs and income stay stable-wide. */
  horseId?: string;
}

const DESCRIPTION = /^(\S+) training for (.+)$/;

function toEntry(tx: Transaction, horses: WorkoutLedgerInput["horses"]): WorkoutEntry {
  const parsed = DESCRIPTION.exec(tx.description);
  const gains = tx.workout?.gains ?? {};
  const horseName =
    (tx.horseId ? horses[tx.horseId]?.name : undefined) ?? parsed?.[2] ?? "Unknown horse";
  return {
    id: tx.id,
    day: tx.day,
    ...(tx.horseId ? { horseId: tx.horseId } : {}),
    horseName,
    type: tx.workout?.type ?? parsed?.[1] ?? "workout",
    cost: Math.abs(tx.amount),
    gains,
    gainTotal: Object.values(gains).reduce((sum, g) => sum + g, 0),
    ...(tx.workout ? { energy: tx.workout.energy } : {}),
    itemised: !!tx.workout,
  };
}

function perPoint(spend: number, points: number): number | undefined {
  return points > 0 ? spend / points : undefined;
}

export function buildWorkoutLedger(input: WorkoutLedgerInput): WorkoutLedger {
  const { transactions, horses, fromDay, toDay, horseId } = input;
  const inRange = transactions.filter((t) => t.day >= fromDay && t.day <= toDay);

  const entries = inRange
    .filter((t) => t.subcategory === "training" && t.amount < 0)
    .filter((t) => !horseId || t.horseId === horseId)
    .map((t) => toEntry(t, horses))
    .sort((a, b) => b.day - a.day || a.horseName.localeCompare(b.horseName));
  const workoutIds = new Set(entries.map((e) => e.id));

  const dayMap = new Map<number, WorkoutDayRow>();
  for (const e of entries) {
    const row = dayMap.get(e.day) ?? {
      day: e.day,
      workouts: 0,
      spend: 0,
      gainTotal: 0,
      otherExpenses: 0,
      income: 0,
      net: 0,
      netWithoutWorkouts: 0,
    };
    row.workouts += 1;
    row.spend += e.cost;
    row.gainTotal += e.gainTotal;
    dayMap.set(e.day, row);
  }

  let income = 0;
  let paidOut = 0;
  for (const t of inRange) {
    if (t.amount > 0) income += t.amount;
    else paidOut += -t.amount;
    const row = dayMap.get(t.day);
    if (!row || workoutIds.has(t.id)) continue;
    if (t.amount > 0) row.income += t.amount;
    else row.otherExpenses += -t.amount;
  }
  for (const row of dayMap.values()) {
    row.netWithoutWorkouts = row.income - row.otherExpenses;
    row.net = row.netWithoutWorkouts - row.spend;
  }

  const horseMap = new Map<string, WorkoutHorseRow & { itemisedSpend: number }>();
  const typeMap = new Map<string, WorkoutTypeRow & { itemisedSpend: number }>();
  let spend = 0;
  let gainTotal = 0;
  let itemisedSpend = 0;
  for (const e of entries) {
    spend += e.cost;
    gainTotal += e.gainTotal;
    if (e.itemised) itemisedSpend += e.cost;

    const key = e.horseId ?? e.horseName;
    const h = horseMap.get(key) ?? {
      horseId: key,
      horseName: e.horseName,
      workouts: 0,
      spend: 0,
      gainTotal: 0,
      lastDay: e.day,
      itemisedSpend: 0,
    };
    h.workouts += 1;
    h.spend += e.cost;
    h.gainTotal += e.gainTotal;
    h.lastDay = Math.max(h.lastDay, e.day);
    if (e.itemised) h.itemisedSpend += e.cost;
    horseMap.set(key, h);

    const t = typeMap.get(e.type) ?? {
      type: e.type,
      workouts: 0,
      spend: 0,
      gainTotal: 0,
      itemisedSpend: 0,
    };
    t.workouts += 1;
    t.spend += e.cost;
    t.gainTotal += e.gainTotal;
    if (e.itemised) t.itemisedSpend += e.cost;
    typeMap.set(e.type, t);
  }

  const finish = <T extends { spend: number; gainTotal: number; itemisedSpend: number }>(
    row: T,
  ): Omit<T, "itemisedSpend"> & { costPerPoint?: number } => {
    const { itemisedSpend: itemised, ...rest } = row;
    const cpp = perPoint(itemised, row.gainTotal);
    return { ...rest, ...(cpp !== undefined ? { costPerPoint: cpp } : {}) };
  };

  const rangeDays = Math.max(1, toDay - fromDay + 1);
  const cpp = perPoint(itemisedSpend, gainTotal);
  const netWithoutWorkouts = income - (paidOut - spend);

  return {
    entries,
    days: [...dayMap.values()].sort((a, b) => b.day - a.day),
    horses: [...horseMap.values()]
      .map(finish)
      .sort((a, b) => b.spend - a.spend || a.horseName.localeCompare(b.horseName)),
    types: [...typeMap.values()]
      .map(finish)
      .sort((a, b) => b.spend - a.spend || a.type.localeCompare(b.type)),
    totals: {
      workouts: entries.length,
      spend,
      gainTotal,
      ...(cpp !== undefined ? { costPerPoint: cpp } : {}),
      avgPerDay: spend / rangeDays,
      shareOfExpenses: paidOut > 0 ? spend / paidOut : 0,
      income,
      net: netWithoutWorkouts - spend,
      netWithoutWorkouts,
    },
  };
}

/**
 * Day of each horse's most recent paid workout before `day`, looking back only
 * as far as the longest plan gap needs.
 * @param transactions
 * @param day
 * @param lookbackDays
 */
export function lastWorkoutDays(
  transactions: readonly Transaction[],
  day: number,
  lookbackDays = 7,
): Map<string, number> {
  const last = new Map<string, number>();
  for (let i = transactions.length - 1; i >= 0; i--) {
    const t = transactions[i];
    if (!t) continue;
    if (t.day < day - lookbackDays) break;
    if (t.subcategory !== "training" || !t.horseId || t.day >= day) continue;
    if ((last.get(t.horseId) ?? -Infinity) < t.day) last.set(t.horseId, t.day);
  }
  return last;
}
