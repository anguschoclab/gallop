import { describe, it, expect } from "vitest";
import { generateRaceName } from "@/domains/race/simulation/naming/raceNameGenerator";
import { jumpRaceClassLabel } from "@/domains/race/model/jumpsConstants";
import { createRng } from "@/shared/common/rng";
import type { Track } from "@/shared/data/accessors/tracksAccessor";

function mkTrack(country = "Great Britain"): Track {
  return {
    id: "t1",
    name: "Cheltenham",
    country,
    courses: [],
  };
}

describe("jumpRaceClassLabel", () => {
  it("maps flat classes to NH-style labels per discipline", () => {
    expect(jumpRaceClassLabel("Maiden", "hurdle")).toMatch(/Maiden Hurdle/i);
    expect(jumpRaceClassLabel("Maiden", "chase")).toMatch(/Maiden Chase|Beginners/i);
    expect(jumpRaceClassLabel("Allowance", "hurdle")).toMatch(/Hurdle/i);
    expect(jumpRaceClassLabel("Allowance", "chase")).toMatch(/Chase/i);
    expect(jumpRaceClassLabel("Handicap", "hurdle")).toMatch(/Handicap Hurdle/i);
    expect(jumpRaceClassLabel("Handicap", "chase")).toMatch(/Handicap Chase/i);
    expect(jumpRaceClassLabel("Stakes", "chase")).toMatch(/Chase/i);
  });

  it("flat discipline labels stay unchanged", () => {
    const label = jumpRaceClassLabel("Allowance", "flat");
    expect(label).not.toMatch(/Hurdle|Chase/i);
  });
});

describe("generateRaceName with discipline", () => {
  it("maiden hurdles get hurdle names", () => {
    const names = Array.from({ length: 12 }, (_, i) =>
      generateRaceName({
        track: mkTrack(),
        raceClass: "Maiden",
        discipline: "hurdle",
        distance: 3200,
        rng: createRng(i + 1),
      }),
    );
    expect(names.some((n) => /hurdle/i.test(n))).toBe(true);
  });

  it("chases get chase names", () => {
    const names = Array.from({ length: 12 }, (_, i) =>
      generateRaceName({
        track: mkTrack(),
        raceClass: "Handicap",
        discipline: "chase",
        distance: 4200,
        rng: createRng(i + 50),
      }),
    );
    expect(names.some((n) => /chase/i.test(n))).toBe(true);
  });

  it("flat races never produce hurdle/chase names", () => {
    const names = Array.from({ length: 24 }, (_, i) =>
      generateRaceName({
        track: mkTrack(),
        raceClass: "Allowance",
        discipline: "flat",
        distance: 1600,
        rng: createRng(i + 100),
      }),
    );
    expect(names.every((n) => !/hurdle|chase/i.test(n))).toBe(true);
  });
});
