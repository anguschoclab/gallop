import type { Transaction } from "@/domains/transactions/model/transactionTypes";

export interface TrainingSpendDay {
  day: number;
  spend: number;
  /** Daily workout cost as a share of current cash; null when cash is not positive. */
  cashShare: number | null;
}

export interface TrainingSpendSummary {
  days: TrainingSpendDay[];
  today: number;
  total: number;
  average: number;
  cash: number;
  totalCashShare: number | null;
}

/**
 * Daily workout costs for the finances page, including zero-cost days.
 * @param transactions - Stable money ledger
 * @param day - Current game day
 * @param cash - Current stable cash
 * @param windowDays - Maximum number of days to show
 */
export function buildTrainingSpendSummary(
  transactions: readonly Transaction[],
  day: number,
  cash: number,
  windowDays = 7,
): TrainingSpendSummary {
  const count = Math.max(1, Math.min(Math.floor(windowDays), Math.max(1, day)));
  const fromDay = Math.max(1, day - count + 1);
  const costs = new Map<number, number>();
  for (const transaction of transactions) {
    if (
      transaction.subcategory === "training" &&
      transaction.amount < 0 &&
      transaction.day >= fromDay &&
      transaction.day <= day
    ) {
      costs.set(transaction.day, (costs.get(transaction.day) ?? 0) + Math.abs(transaction.amount));
    }
  }
  const days = Array.from({ length: count }, (_, index) => {
    const currentDay = fromDay + index;
    const spend = costs.get(currentDay) ?? 0;
    return { day: currentDay, spend, cashShare: cash > 0 ? spend / cash : null };
  });
  const total = days.reduce((sum, row) => sum + row.spend, 0);
  return {
    days,
    today: costs.get(day) ?? 0,
    total,
    average: total / count,
    cash,
    totalCashShare: cash > 0 ? total / cash : null,
  };
}
