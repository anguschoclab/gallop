import { describe, expect, it } from "vitest";
import { buildWorkoutLedger } from "@/domains/training/simulation/workoutLedger";
import type { Transaction } from "@/domains/transactions/model/transactionTypes";

let n = 0;
function tx(partial: Partial<Transaction>): Transaction {
  n += 1;
  return {
    id: `t${n}`,
    day: 1,
    type: "expense",
    subcategory: "training",
    amount: -75,
    description: "speed training for Ember",
    balanceAfter: 0,
    recurring: false,
    ...partial,
  };
}

const horses = { h1: { name: "Ember" }, h2: { name: "Flint" } };

describe("buildWorkoutLedger", () => {
  it("sets each day's workout cost against that day's other money in and out", () => {
    const ledger = buildWorkoutLedger({
      horses,
      fromDay: 1,
      toDay: 10,
      transactions: [
        tx({ day: 3, horseId: "h1", amount: -75 }),
        tx({ day: 3, horseId: "h2", amount: -100, description: "bullet training for Flint" }),
        tx({ day: 3, subcategory: "upkeep", amount: -200, description: "Upkeep" }),
        tx({ day: 3, type: "income", subcategory: "prize_money", amount: 1000, description: "P" }),
        tx({ day: 4, subcategory: "upkeep", amount: -200, description: "Upkeep" }),
      ],
    });

    expect(ledger.days).toEqual([
      {
        day: 3,
        workouts: 2,
        spend: 175,
        gainTotal: 0,
        otherExpenses: 200,
        income: 1000,
        net: 625,
        netWithoutWorkouts: 800,
      },
    ]);
    expect(ledger.totals.spend).toBe(175);
    expect(ledger.totals.avgPerDay).toBe(17.5);
    expect(ledger.totals.shareOfExpenses).toBeCloseTo(175 / 575);
    expect(ledger.totals.net).toBe(425);
    expect(ledger.totals.netWithoutWorkouts).toBe(600);
  });

  it("totals spend and stat points per horse and per workout type", () => {
    const ledger = buildWorkoutLedger({
      horses,
      fromDay: 1,
      toDay: 10,
      transactions: [
        tx({
          day: 2,
          horseId: "h1",
          amount: -75,
          workout: { type: "speed", gains: { speed: 2 }, energy: -18 },
        }),
        tx({
          day: 3,
          horseId: "h1",
          amount: -75,
          workout: { type: "speed", gains: {}, energy: -18 },
        }),
        tx({
          day: 3,
          horseId: "h2",
          amount: -100,
          description: "bullet training for Flint",
          workout: { type: "bullet", gains: { speed: 1, acceleration: 1 }, energy: -25 },
        }),
      ],
    });

    expect(ledger.horses).toEqual([
      {
        horseId: "h1",
        horseName: "Ember",
        workouts: 2,
        spend: 150,
        gainTotal: 2,
        lastDay: 3,
        costPerPoint: 75,
      },
      {
        horseId: "h2",
        horseName: "Flint",
        workouts: 1,
        spend: 100,
        gainTotal: 2,
        lastDay: 3,
        costPerPoint: 50,
      },
    ]);
    expect(ledger.types.map((t) => [t.type, t.workouts, t.spend])).toEqual([
      ["speed", 2, 150],
      ["bullet", 1, 100],
    ]);
    expect(ledger.totals.costPerPoint).toBe(62.5);
  });

  it("leaves cost per point out for workouts recorded before gains were itemised", () => {
    const ledger = buildWorkoutLedger({
      horses: {},
      fromDay: 1,
      toDay: 5,
      transactions: [tx({ day: 2, horseId: "gone", description: "stamina training for Old Tom" })],
    });

    expect(ledger.entries[0]).toMatchObject({
      horseName: "Old Tom",
      type: "stamina",
      cost: 75,
      itemised: false,
    });
    expect(ledger.totals.costPerPoint).toBeUndefined();
  });

  it("keeps to the day range and the chosen horse", () => {
    const ledger = buildWorkoutLedger({
      horses,
      fromDay: 5,
      toDay: 10,
      horseId: "h2",
      transactions: [
        tx({ day: 4, horseId: "h2" }),
        tx({ day: 6, horseId: "h1" }),
        tx({ day: 7, horseId: "h2", amount: -90 }),
      ],
    });

    expect(ledger.entries.map((e) => e.day)).toEqual([7]);
    expect(ledger.totals.spend).toBe(90);
  });
});
