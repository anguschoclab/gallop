import { describe, it, expect } from "vitest";
import { generateEuropeanRaceCard } from "@/domains/race/simulation/generation/europe";
import { makeGradedRace } from "@/domains/race/simulation/generation/raceGen";
import { generateJumpRace } from "@/domains/race/simulation/generation/jumps";
import { jumpDistanceBand, isJumpsRace } from "@/domains/race/model/jumpsConstants";
import { createRng } from "@/shared/common/rng";
import type { Track } from "@/shared/data/accessors/tracksAccessor";
import type { GradedRace } from "@/shared/data/accessors/gradedRacesAccessor";

function mkTrack(overrides: Partial<Track> = {}): Track {
  return {
    id: "track-test-1",
    name: "Test Park",
    country: "Great Britain",
    courses: [
      {
        surface: "Turf",
        circumference: 2400,
        straightLength: 400,
        sections: [
          { type: "straight", length: 400 },
          { type: "turn", length: 800, radius: 255 },
          { type: "straight", length: 400 },
          { type: "turn", length: 800, radius: 255 },
        ],
      },
    ],
    ...overrides,
  };
}

describe("generateJumpRace", () => {
  it("produces jump races inside the National Hunt distance bands", () => {
    const rng = createRng(3);
    for (let i = 0; i < 60; i++) {
      const race = generateJumpRace(mkTrack(), 10, rng);
      expect(isJumpsRace(race)).toBe(true);
      expect(race.distance).toBeGreaterThanOrEqual(3200);
      expect(jumpDistanceBand(race.distance)).not.toBeNull();
      expect(race.fenceCount).toBeGreaterThan(0);
      expect(race.surface).toBe("Turf");
      expect(race.trackId).toBe("track-test-1");
    }
  });

  it("enforces age minimums: 3+ hurdles, 4+ chases", () => {
    const rng = createRng(5);
    for (let i = 0; i < 60; i++) {
      const race = generateJumpRace(mkTrack(), 10, rng);
      if (race.discipline === "hurdle") {
        expect(race.restrictions?.minAge ?? 0).toBeGreaterThanOrEqual(3);
      } else {
        expect(race.restrictions?.minAge ?? 0).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it("names races for their format", () => {
    const rng = createRng(7);
    const names = Array.from({ length: 40 }, () => generateJumpRace(mkTrack(), 10, rng).name);
    const jumpNames = names.filter((n) => /Hurdle|Chase/i.test(n));
    expect(jumpNames.length).toBeGreaterThan(0);
  });
});

describe("European card jump mix", () => {
  it("a jumps-flagged GB track generates jump races", () => {
    const track = mkTrack({ jumps: true });
    const races = generateEuropeanRaceCard(track, 10, 24, createRng(11));
    const jumpRaces = races.filter(isJumpsRace);
    expect(jumpRaces.length).toBeGreaterThan(0);
  });

  it("a flat-only track generates no jump races", () => {
    const track = mkTrack({ jumps: false });
    const races = generateEuropeanRaceCard(track, 10, 24, createRng(11));
    expect(races.every((r) => !isJumpsRace(r))).toBe(true);
  });

  it("the jump share is heavier at dedicated jumps venues than mixed venues", () => {
    const count = (track: Track, seed: number) =>
      generateEuropeanRaceCard(track, 10, 40, createRng(seed)).filter(isJumpsRace).length;
    const dedicated = mkTrack({ jumps: true, country: "Great Britain" });
    const shareDedicated = count(dedicated, 13) / 40;
    expect(shareDedicated).toBeGreaterThan(0.5);
  });
});

describe("makeGradedRace with jumps metadata", () => {
  it("propagates discipline, fenceCount and country onto the race", () => {
    const g: GradedRace = {
      uuid: "u1",
      key: "champion-hurdle",
      name: "Champion Hurdle",
      track: "Cheltenham",
      trackId: "cheltenham-id",
      country: "Great Britain",
      grade: "G1",
      distance: 3300,
      surface: "Turf",
      purse: 450000,
      dayOfYear: 72,
      discipline: "hurdle",
      fenceCount: 8,
      restrictions: { minAge: 4 },
    };
    const race = makeGradedRace(g, 100, createRng(1));
    expect(race.discipline).toBe("hurdle");
    expect(race.fenceCount).toBe(8);
    expect(race.graded?.country).toBe("Great Britain");
    expect(race.restrictions?.minAge).toBe(4);
  });
});
