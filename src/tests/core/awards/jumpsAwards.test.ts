import { describe, it, expect } from "vitest";
import {
  determineRegionalWinners,
  determineJumpsJockeyWinners,
} from "@/domains/awards/simulation/scoring";
import { createTestHorse } from "@/tests/helpers";
import { createTestJockey } from "@/tests/helpers";
import type { Horse, Race } from "@/platform/game/types";
import { asJockeyId, asHorseId } from "@/shared/types/branded";

function gradedJumpsRace(id: string, day: number, track = "Cheltenham"): Race {
  return {
    id,
    name: "Champion Hurdle",
    day,
    distance: 3300,
    raceClass: "Graded",
    entryFee: 0,
    purse: 400000,
    fieldSize: 10,
    entries: [],
    resolved: true,
    discipline: "hurdle",
    graded: { key: "champion-hurdle", grade: "G1", track, surface: "Turf" },
  };
}

function gradedFlatRace(id: string, day: number): Race {
  return {
    id,
    name: "Ascot Gold Cup",
    day,
    distance: 4000,
    raceClass: "Graded",
    entryFee: 0,
    purse: 400000,
    fieldSize: 10,
    entries: [],
    resolved: true,
    discipline: "flat",
    graded: { key: "ascot-gold-cup", grade: "G1", track: "Ascot", surface: "Turf" },
  };
}

const YEAR = 1;

function jumpsHistory(raceId: string, day: number): Horse["raceHistory"] {
  return [
    {
      raceId,
      raceName: "Champion Hurdle",
      position: 1,
      day,
      grade: "G1",
      distance: 3300,
      surface: "Turf",
      purseEarned: 240000,
      raceFormat: "hurdle",
    },
  ];
}

describe("champion_steeplechase eligibility", () => {
  it("scores jump-format wins, not flat wins", () => {
    const jumpsWinner = createTestHorse({
      id: asHorseId("jumper"),
      age: 5,
      raceHistory: jumpsHistory("jr1", 100),
    });
    const flatWinner = createTestHorse({
      id: asHorseId("flat"),
      age: 5,
      raceHistory: [
        {
          raceId: "fr1",
          raceName: "Ascot Gold Cup",
          position: 1,
          day: 100,
          grade: "G1",
          distance: 4000,
          surface: "Turf",
          purseEarned: 240000,
          raceFormat: "flat",
        },
      ],
    });
    const raceMap = new Map<string, Race>([
      ["jr1", gradedJumpsRace("jr1", 100)],
      ["fr1", gradedFlatRace("fr1", 100)],
    ]);

    const winners = determineRegionalWinners([jumpsWinner, flatWinner], YEAR, "europe", raceMap);
    const steeple = winners.find((w) => w.category === "champion_steeplechase");
    expect(steeple).toBeDefined();
    expect(steeple!.horseId).toBe("jumper");
  });
});

describe("determineJumpsJockeyWinners", () => {
  it("crowns the jockey with the best jump-race record", () => {
    const j1 = createTestJockey({ id: asJockeyId("j1") });
    const j2 = createTestJockey({ id: asJockeyId("j2") });
    const race = gradedJumpsRace("jr1", 100);
    race.entries = [
      { horseId: asHorseId("h1"), ownership: { type: "unowned" }, jockeyId: asJockeyId("j1") },
      { horseId: asHorseId("h2"), ownership: { type: "unowned" }, jockeyId: asJockeyId("j2") },
    ];

    const h1 = createTestHorse({
      id: asHorseId("h1"),
      age: 5,
      raceHistory: [
        {
          raceId: "jr1",
          raceName: "Champion Hurdle",
          position: 1,
          day: 100,
          grade: "G1",
          raceFormat: "hurdle",
          jockeyId: asJockeyId("j1"),
        },
      ],
    });
    const h2 = createTestHorse({
      id: asHorseId("h2"),
      age: 5,
      raceHistory: [
        {
          raceId: "jr1",
          raceName: "Champion Hurdle",
          position: 4,
          day: 100,
          grade: "G1",
          raceFormat: "hurdle",
          jockeyId: asJockeyId("j2"),
        },
      ],
    });

    const awards = determineJumpsJockeyWinners(
      [h1, h2],
      [j1, j2],
      new Map([["jr1", race]]),
      YEAR,
      "europe",
    );
    expect(awards.length).toBe(1);
    const award = awards[0];
    expect(award.category).toBe("jumps_jockey_of_the_year");
    expect(award.winnerType).toBe("jockey");
    expect(award.jockeyId).toBe("j1");
    expect(award.jockeyName).toBeTruthy();
  });

  it("ignores flat rides entirely", () => {
    const j1 = createTestJockey({ id: asJockeyId("j1") });
    const race = gradedFlatRace("fr1", 100);
    const h = createTestHorse({
      id: asHorseId("h1"),
      age: 5,
      raceHistory: [
        {
          raceId: "fr1",
          raceName: "Ascot Gold Cup",
          position: 1,
          day: 100,
          grade: "G1",
          raceFormat: "flat",
          jockeyId: asJockeyId("j1"),
        },
      ],
    });
    const awards = determineJumpsJockeyWinners([h], [j1], new Map([["fr1", race]]), YEAR, "europe");
    expect(awards.length).toBe(0);
  });
});
