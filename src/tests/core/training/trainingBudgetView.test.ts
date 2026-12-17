import { describe, expect, it } from "vitest";
import { createTestHorse } from "@/tests/helpers";
import { makePlayerOwned } from "@/domains/horse/simulation/ownership";
import { buildTrainingBudgetView } from "@/domains/training/simulation/trainingBudgetView";

function horse(id: string) {
  const base = createTestHorse({
    id,
    name: id,
    age: 4,
    peakAge: 4,
    potential: 90,
    energy: 100,
    ownership: makePlayerOwned(),
    lifecycleStatus: "active",
  });
  return { ...base, stats: { ...base.stats, speed: 70, stamina: 60, acceleration: 70 } };
}

describe("buildTrainingBudgetView", () => {
  it("shows which horses fit the next day's cap and preserves the cash reserve", () => {
    const view = buildTrainingBudgetView({
      horses: [horse("a"), horse("b")],
      races: [],
      transactions: [],
      day: 10,
      cash: 5_100,
      dailyCap: 75,
    });

    expect(view.plannedWorkouts).toBe(1);
    expect(view.plannedSpend).toBe(75);
    expect(view.cashAfter).toBe(5_025);
    expect(view.capRemaining).toBe(0);
    expect(view.rows[0]?.assessment).toMatchObject({ ok: true, cost: 75 });
    expect(view.rows[1]?.assessment).toMatchObject({ ok: false, reason: "daily_cap" });
  });

  it("keeps uncapped behaviour when no budget has been saved", () => {
    const view = buildTrainingBudgetView({
      horses: [horse("a"), horse("b")],
      races: [],
      transactions: [],
      day: 10,
      cash: 50_000,
    });
    expect(view.plannedWorkouts).toBe(2);
    expect(view.capRemaining).toBeNull();
  });
});
