import { describe, expect, it } from "vitest";
import { createTestHorse } from "@/tests/helpers";
import { makePlayerOwned } from "@/domains/horse/simulation/ownership";
import {
  bestValuePlan,
  compareTrainingPlans,
  mostGainsPlan,
} from "@/domains/training/simulation/trainingPlanComparison";

const base = createTestHorse({
  id: "h1",
  name: "Ember",
  age: 4,
  peakAge: 4,
  potential: 90,
  energy: 100,
  ownership: makePlayerOwned(),
  lifecycleStatus: "active",
});
const horse = { ...base, stats: { ...base.stats, speed: 65, stamina: 60, acceleration: 65 } };

describe("compareTrainingPlans", () => {
  it("compares every frequency and intensity by seven-day cost and expected gains", () => {
    const rows = compareTrainingPlans({ horses: [horse], races: [], day: 10, cash: 50_000 });
    expect(rows).toHaveLength(9);
    const daily = rows.find((row) => row.frequency === "daily" && row.intensity === "standard");
    const everyOther = rows.find(
      (row) => row.frequency === "every_other_day" && row.intensity === "standard",
    );
    expect(daily?.spend).toBe(525);
    expect(everyOther?.spend).toBe(300);
    expect(daily?.gain).toBeGreaterThan(everyOther?.gain ?? Infinity);
    expect(bestValuePlan(rows)?.costPerPoint).toBeGreaterThan(0);
    expect(mostGainsPlan(rows)?.gain).toBeGreaterThan(0);
  });
});
