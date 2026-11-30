import { describe, it, expect } from "vitest";
import { isHorseEligibleForRace } from "@/domains/race/simulation/eligibility";
import type { Horse, Race } from "@/platform/game/types";
import { createTestHorse } from "@/tests/helpers";

function mkHorse(overrides: Partial<Horse> = {}): Horse {
  return createTestHorse({ id: "h1", name: "Test", age: 4, gender: "horse", ...overrides });
}

function mkRace(overrides: Partial<Race> = {}): Race {
  return {
    id: "r1",
    name: "Test Race",
    day: 10,
    distance: 1600,
    raceClass: "Allowance",
    entryFee: 300,
    purse: 6000,
    fieldSize: 8,
    entries: [],
    resolved: false,
    ...overrides,
  };
}

const noPregnant = new Set<string>();

describe("maiden eligibility is discipline-scoped", () => {
  it("a flat winner is still eligible for a maiden hurdle", () => {
    const horse = mkHorse({
      raceHistory: [
        {
          raceId: "r0",
          raceName: "Flat Maiden",
          position: 1,
          day: 5,
          raceFormat: "flat",
        },
      ],
    });
    const race = mkRace({ raceClass: "Maiden", discipline: "hurdle", distance: 3200 });
    expect(isHorseEligibleForRace(horse, race, noPregnant)).toBe(true);
  });

  it("a hurdle winner is NOT eligible for a maiden hurdle", () => {
    const horse = mkHorse({
      raceHistory: [
        {
          raceId: "r0",
          raceName: "Maiden Hurdle",
          position: 1,
          day: 5,
          raceFormat: "hurdle",
        },
      ],
    });
    const race = mkRace({ raceClass: "Maiden", discipline: "hurdle", distance: 3200 });
    expect(isHorseEligibleForRace(horse, race, noPregnant)).toBe(false);
  });

  it("a chase win also blocks maiden hurdles (same jumps pool)", () => {
    const horse = mkHorse({
      raceHistory: [
        {
          raceId: "r0",
          raceName: "Beginners' Chase",
          position: 1,
          day: 5,
          raceFormat: "chase",
        },
      ],
    });
    const race = mkRace({ raceClass: "Maiden", discipline: "hurdle", distance: 3200 });
    expect(isHorseEligibleForRace(horse, race, noPregnant)).toBe(false);
  });

  it("a jumps winner is still eligible for a flat maiden", () => {
    const horse = mkHorse({
      raceHistory: [
        {
          raceId: "r0",
          raceName: "Maiden Hurdle",
          position: 1,
          day: 5,
          raceFormat: "hurdle",
        },
      ],
    });
    const race = mkRace({ raceClass: "Maiden", discipline: "flat", distance: 1600 });
    expect(isHorseEligibleForRace(horse, race, noPregnant)).toBe(true);
  });

  it("legacy history entries without raceFormat count as flat", () => {
    const horse = mkHorse({
      raceHistory: [{ raceId: "r0", raceName: "Flat Maiden", position: 1, day: 5 }],
    });
    // Legacy win (no raceFormat) → flat pool: blocks flat maiden, not maiden hurdle
    expect(
      isHorseEligibleForRace(horse, mkRace({ raceClass: "Maiden", distance: 1600 }), noPregnant),
    ).toBe(false);
    expect(
      isHorseEligibleForRace(
        horse,
        mkRace({ raceClass: "Maiden", discipline: "hurdle", distance: 3200 }),
        noPregnant,
      ),
    ).toBe(true);
  });
});

describe("win-condition eligibility is discipline-scoped", () => {
  it("N1X over jumps only counts jumps wins", () => {
    const horse = mkHorse({
      raceHistory: [
        {
          raceId: "r0",
          raceName: "Allowance",
          position: 1,
          day: 5,
          raceClass: "Allowance",
          raceFormat: "flat",
        },
      ],
    });
    const race = mkRace({
      raceClass: "Allowance",
      winCondition: "N1X",
      discipline: "hurdle",
      distance: 3300,
    });
    expect(isHorseEligibleForRace(horse, race, noPregnant)).toBe(true);
  });

  it("a jumps allowance win blocks N1X over jumps", () => {
    const horse = mkHorse({
      raceHistory: [
        {
          raceId: "r0",
          raceName: "Novices' Hurdle",
          position: 1,
          day: 5,
          raceClass: "Allowance",
          raceFormat: "hurdle",
        },
      ],
    });
    const race = mkRace({
      raceClass: "Allowance",
      winCondition: "N1X",
      discipline: "hurdle",
      distance: 3300,
    });
    expect(isHorseEligibleForRace(horse, race, noPregnant)).toBe(false);
  });
});

describe("age restrictions for jump formats", () => {
  it("2yo cannot enter a hurdle (minAge 3)", () => {
    const horse = mkHorse({ age: 2 });
    const race = mkRace({
      raceClass: "Maiden",
      discipline: "hurdle",
      distance: 3200,
      restrictions: { minAge: 3 },
    });
    expect(isHorseEligibleForRace(horse, race, noPregnant)).toBe(false);
  });

  it("3yo cannot enter a chase (minAge 4)", () => {
    const horse = mkHorse({ age: 3 });
    const race = mkRace({
      raceClass: "Maiden",
      discipline: "chase",
      distance: 3900,
      restrictions: { minAge: 4 },
    });
    expect(isHorseEligibleForRace(horse, race, noPregnant)).toBe(false);
  });
});
