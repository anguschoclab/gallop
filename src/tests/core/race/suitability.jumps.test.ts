import { describe, it, expect } from "vitest";
import {
  SUITABILITY_SCORERS,
  buildSuitabilityContext,
  scoreDiscipline,
} from "@/domains/race/simulation/raceSuitabilityScorers";
import { calculateRaceSuitability } from "@/domains/race/simulation/entryScoring";
import { createTestHorse } from "@/tests/helpers";
import type { Race, Stable } from "@/platform/game/types";

function mkRace(overrides: Partial<Race> = {}): Race {
  return {
    id: "r1",
    name: "Test Race",
    day: 10,
    distance: 3300,
    raceClass: "Allowance",
    entryFee: 300,
    purse: 20000,
    fieldSize: 10,
    entries: [],
    resolved: false,
    surface: "Turf",
    ...overrides,
  };
}

function mkStable(): Stable {
  return {
    id: "s1",
    name: "Test Stable",
    tier: "mid",
    personality: "conservative",
    country: "Great Britain",
  } as unknown as Stable;
}

describe("scoreDiscipline", () => {
  it("is in the suitability scorer registry", () => {
    expect(SUITABILITY_SCORERS).toContain(scoreDiscipline);
  });

  it("rewards a strong jumper on a jump race", () => {
    const jumper = createTestHorse();
    jumper.stats.jumping = 90;
    const race = mkRace({ discipline: "hurdle" });
    const score = scoreDiscipline(buildSuitabilityContext(jumper, race, mkStable()));
    expect(score).toBeGreaterThan(0);
  });

  it("penalizes a flat-bred horse on a jump race", () => {
    const flat = createTestHorse();
    flat.stats.jumping = 20;
    const race = mkRace({ discipline: "chase" });
    const score = scoreDiscipline(buildSuitabilityContext(flat, race, mkStable()));
    expect(score).toBeLessThan(0);
  });

  it("is neutral on flat races regardless of jumping stat", () => {
    const jumper = createTestHorse();
    jumper.stats.jumping = 90;
    const race = mkRace({ discipline: "flat", distance: 1600 });
    expect(scoreDiscipline(buildSuitabilityContext(jumper, race, mkStable()))).toBe(0);
    const race2 = mkRace({ distance: 1600 });
    expect(scoreDiscipline(buildSuitabilityContext(jumper, race2, mkStable()))).toBe(0);
  });
});

describe("calculateRaceSuitability integration", () => {
  it("jumpers prefer jump races over identical flat races", () => {
    const jumper = createTestHorse();
    jumper.stats.jumping = 85;
    jumper.distanceAptitude = 3300;
    const stable = mkStable();
    const jumpsRace = mkRace({ discipline: "hurdle", distance: 3300 });
    const flatRace = mkRace({ discipline: "flat", distance: 3300 });
    const jumpsScore = calculateRaceSuitability(jumper, jumpsRace, stable);
    const flatScore = calculateRaceSuitability(jumper, flatRace, stable);
    expect(jumpsScore).toBeGreaterThan(flatScore);
  });
});
