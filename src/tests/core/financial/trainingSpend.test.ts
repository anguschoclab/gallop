import { describe, expect, it } from "vitest";
import type { Transaction } from "@/domains/transactions/model/transactionTypes";
import { buildTrainingSpendSummary } from "@/domains/financial/simulation/trainingSpend";

function tx(
  day: number,
  amount: number,
  subcategory: Transaction["subcategory"] = "training",
): Transaction {
  return {
    id: `${day}-${amount}-${subcategory}`,
    day,
    type: amount < 0 ? "expense" : "income",
    subcategory,
    amount,
    description: "Test",
    balanceAfter: 1_000,
    recurring: false,
  };
}

describe("buildTrainingSpendSummary", () => {
  it("includes zero-cost days and compares daily training with current cash", () => {
    const result = buildTrainingSpendSummary(
      [tx(9, -75), tx(10, -75), tx(10, -25), tx(10, -500, "upkeep"), tx(3, -75)],
      10,
      1_000,
    );
    expect(result.days).toHaveLength(7);
    expect(result.days.map((row) => row.spend)).toEqual([0, 0, 0, 0, 0, 75, 100]);
    expect(result.today).toBe(100);
    expect(result.total).toBe(175);
    expect(result.average).toBe(25);
    expect(result.days[6]?.cashShare).toBe(0.1);
    expect(result.totalCashShare).toBe(0.175);
  });

  it("does not show days before a new game's first day", () => {
    const result = buildTrainingSpendSummary([tx(1, -75), tx(2, -75)], 2, 1_000);
    expect(result.days.map((row) => row.day)).toEqual([1, 2]);
    expect(result.average).toBe(75);
  });
});
