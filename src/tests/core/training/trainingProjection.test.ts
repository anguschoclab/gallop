import { describe, expect, it } from "vitest";
import type { Horse, Race } from "@/platform/game/types";
import { createTestHorse } from "@/tests/helpers";
import { makePlayerOwned } from "@/domains/horse/simulation/ownership";
import {
  projectStableTraining,
  raceDayKey,
} from "@/domains/training/simulation/trainingProjection";

function horse(id: string, overrides: Partial<Horse> = {}): Horse {
  const base = createTestHorse({
    id,
    name: id,
    age: 4,
    peakAge: 4,
    potential: 90,
    energy: 80,
    ownership: makePlayerOwned(),
    lifecycleStatus: "active",
  });
  return {
    ...base,
    stats: { ...base.stats, speed: 70, stamina: 60, acceleration: 70 },
    ...overrides,
  };
}

function race(day: number): Race {
  return {
    id: `r${day}`,
    name: "Future Stakes",
    day,
    distance: 1600,
    surface: "Turf",
    entries: [{ horseId: "h1", ownership: makePlayerOwned() }],
    resolved: false,
  } as Race;
}

describe("projectStableTraining", () => {
  it("estimates a week of gains and spending without mutating the horses", () => {
    const mine = horse("h1");
    const result = projectStableTraining({
      horses: [mine],
      races: [],
      day: 10,
      days: 7,
      cash: 50_000,
      planFor: () => ({ frequency: "daily", intensity: "standard" }),
    });

    expect(result.workouts).toBe(7);
    expect(result.spend).toBe(525);
    expect(result.gains.stamina).toBeGreaterThan(0);
    expect(result.horses.h1?.stats.stamina).toBeGreaterThan(60);
    expect(mine.stats.stamina).toBe(60);
    expect(result.costPerPoint).toBeGreaterThan(0);
  });

  it("bounds expected race-day stats with no-gain and all-gain outcomes", () => {
    const input = {
      horses: [horse("h1")],
      races: [race(14)],
      day: 10,
      days: 4,
      cash: 50_000,
      planFor: () => ({ frequency: "daily", intensity: "standard" }) as const,
      captureDays: new Map([["h1", 14]]),
    };
    const low = projectStableTraining({ ...input, gainScenario: "minimum" });
    const likely = projectStableTraining(input);
    const high = projectStableTraining({ ...input, gainScenario: "maximum" });
    const key = raceDayKey("h1", 14);

    expect(low.raceDays[key]?.stats.stamina).toBe(60);
    expect(likely.raceDays[key]?.stats.stamina).toBeGreaterThan(60);
    expect(high.raceDays[key]?.stats.stamina).toBeGreaterThan(
      likely.raceDays[key]?.stats.stamina ?? 0,
    );
    expect(low.raceDays[key]?.spend).toBe(likely.raceDays[key]?.spend);
    expect(high.raceDays[key]?.spend).toBe(likely.raceDays[key]?.spend);
  });

  it("captures race-day stats after tapering the day before and on race day", () => {
    const result = projectStableTraining({
      horses: [horse("h1")],
      races: [race(14)],
      day: 10,
      days: 4,
      cash: 50_000,
      planFor: () => ({ frequency: "daily", intensity: "standard" }),
      captureDays: new Map([["h1", 14]]),
    });

    const raceDay = result.raceDays[raceDayKey("h1", 14)];
    expect(raceDay?.workouts).toBe(2);
    expect(raceDay?.stats.stamina).toBeGreaterThan(60);
    expect(raceDay?.energy).toBeGreaterThan(0);
  });

  it("captures a race happening today without inventing a future workout", () => {
    const result = projectStableTraining({
      horses: [horse("h1")],
      races: [race(10)],
      day: 10,
      days: 0,
      cash: 50_000,
      planFor: () => ({ frequency: "daily", intensity: "standard" }),
      captureDays: new Map([["h1", 10]]),
    });

    expect(result.raceDays[raceDayKey("h1", 10)]).toMatchObject({
      workouts: 0,
      spend: 0,
      stats: { speed: 70, stamina: 60, acceleration: 70 },
      energy: 80,
    });
  });

  it("shares one daily cap between all horses", () => {
    const result = projectStableTraining({
      horses: [horse("h1"), horse("h2")],
      races: [],
      day: 10,
      days: 2,
      cash: 50_000,
      dailyCap: 75,
      planFor: () => ({ frequency: "daily", intensity: "standard" }),
    });

    expect(result.workouts).toBe(2);
    expect(result.spend).toBe(150);
  });
});
