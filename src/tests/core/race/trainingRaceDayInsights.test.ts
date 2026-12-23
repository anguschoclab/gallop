import { describe, expect, it } from "vitest";
import type { Horse, Race } from "@/platform/game/types";
import { createTestHorse } from "@/tests/helpers";
import { makeNpcOwned, makePlayerOwned } from "@/domains/horse/simulation/ownership";
import { asNpcStableId } from "@/shared/types/branded";
import { buildTrainingRaceDayInsights } from "@/domains/race/simulation/trainingRaceDayInsights";

function horse(id: string, player = true): Horse {
  const base = createTestHorse({
    id,
    name: id,
    age: 4,
    peakAge: 4,
    potential: 90,
    energy: 80,
    ownership: player ? makePlayerOwned() : makeNpcOwned(asNpcStableId("rival")),
    lifecycleStatus: "active",
  });
  return { ...base, stats: { ...base.stats, speed: 65, stamina: 60, acceleration: 65 } };
}

function race(day: number): Race {
  return {
    id: "r1",
    name: "Future Stakes",
    day,
    distance: 1600,
    surface: "Turf",
    entries: [
      { horseId: "mine", ownership: makePlayerOwned() },
      { horseId: "rival", ownership: makeNpcOwned(asNpcStableId("rival")) },
    ],
    resolved: false,
  } as Race;
}

describe("buildTrainingRaceDayInsights", () => {
  it("shows a manually entered horse's plan, race-day stats and win-chance lift", () => {
    const rows = buildTrainingRaceDayInsights({
      horses: [horse("mine"), horse("rival", false)],
      races: [race(14)],
      journal: [],
      transactions: [],
      progress: {},
      day: 10,
      trainingPlan: {
        enabled: true,
        stable: { frequency: "daily", intensity: "standard" },
        horses: {},
      },
      automaticTrainingActive: false,
      cash: 50_000,
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ horseId: "mine", managedBy: "training_plan" });
    expect(rows[0]?.nextRace?.raceDay?.workouts).toBe(2);
    expect(rows[0]?.nextRace?.raceDay?.stats.stamina).toBeGreaterThan(60);
    expect(rows[0]?.nextRace?.raceDay?.statRanges.stamina).toMatchObject({ low: 60 });
    expect(rows[0]?.nextRace?.raceDay?.statRanges.stamina.likely).toBeGreaterThan(60);
    expect(rows[0]?.nextRace?.raceDay?.statRanges.stamina.high).toBeGreaterThan(
      rows[0]?.nextRace?.raceDay?.statRanges.stamina.likely ?? 0,
    );
    expect(rows[0]?.nextRace?.raceDay?.winPct).toBeGreaterThan(
      rows[0]?.nextRace?.raceDay?.winPctWithoutPlan ?? 0,
    );
  });

  it("shows no planned gain when the daily cap is zero", () => {
    const rows = buildTrainingRaceDayInsights({
      horses: [horse("mine"), horse("rival", false)],
      races: [race(14)],
      journal: [],
      transactions: [],
      progress: {},
      day: 10,
      trainingPlan: {
        enabled: true,
        stable: { frequency: "daily", intensity: "hard" },
        horses: {},
      },
      automaticTrainingActive: false,
      cash: 50_000,
      dailyCap: 0,
    });

    expect(rows[0]?.nextRace?.raceDay?.workouts).toBe(0);
    expect(rows[0]?.nextRace?.raceDay?.spend).toBe(0);
    expect(rows[0]?.nextRace?.raceDay?.stats.stamina).toBe(60);
    expect(rows[0]?.nextRace?.raceDay?.statRanges.stamina).toEqual({
      low: 60,
      likely: 60,
      high: 60,
    });
  });
});
