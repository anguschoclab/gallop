import { describe, it, expect } from "vitest";
import { sanitizeAndRankResults } from "@/domains/race/simulation/resolution";
import { generateRaceImpacts } from "@/domains/race/simulation/raceImpactGenerator";
import { createTestHorse } from "@/tests/helpers";
import { createRng } from "@/shared/common/rng";
import type { Race, Horse } from "@/platform/game/types";

describe("sanitizeAndRankResults — dnfReason", () => {
  it("carries dnfReason onto ranked results and buckets DNFs last", () => {
    const { ranked, finishers, dnfs } = sanitizeAndRankResults(
      [
        { horseId: "a", time: 95.2 },
        { horseId: "b", time: Infinity, dnfReason: "fell" },
        { horseId: "c", time: 96.0 },
        { horseId: "d", time: Infinity, dnfReason: "pulled_up" },
      ],
      "r1",
    );
    expect(finishers.map((f) => f.horseId)).toEqual(["a", "c"]);
    expect(dnfs.map((d) => d.horseId)).toEqual(["b", "d"]);
    expect(ranked.find((r) => r.horseId === "b")?.dnfReason).toBe("fell");
    expect(ranked.find((r) => r.horseId === "d")?.dnfReason).toBe("pulled_up");
    expect(ranked.map((r) => r.position)).toEqual([1, 2, 3, 4]);
  });
});

function mkJumpRace(): Race {
  return {
    id: "jr1",
    name: "Maiden Hurdle",
    day: 10,
    distance: 3300,
    raceClass: "Maiden",
    entryFee: 100,
    purse: 12000,
    fieldSize: 6,
    entries: [
      { horseId: "h1" as any, ownership: { type: "unowned" } },
      { horseId: "h2" as any, ownership: { type: "unowned" } },
    ],
    resolved: false,
    discipline: "hurdle",
    surface: "Turf",
  };
}

describe("generateRaceImpacts — jump races", () => {
  const mkHorse = (id: string): Horse =>
    createTestHorse({ id: id as any, name: `Horse ${id}`, age: 4 });

  it("skips pace_sample and beyer_update but still emits recovery + race_history with raceFormat", () => {
    const race = mkJumpRace();
    const horses = [mkHorse("h1"), mkHorse("h2")];
    const result = [
      { horseId: "h1", position: 1, time: 240.5 },
      { horseId: "h2", position: 2, time: Infinity, dnfReason: "fell" as const },
    ];
    const runners = [
      { horseId: "h1", gate: 1, dnfReason: undefined },
      { horseId: "h2", gate: 2, dnfReason: "fell" as const },
    ];

    const impacts = generateRaceImpacts({
      race,
      result,
      runners,
      horses,
      jockeys: [],
      newDay: 10,
      calibratedPars: { 3300: 200 },
    });

    const types = impacts.map((i) => i.type);
    expect(types).not.toContain("pace_sample");
    expect(types).not.toContain("beyer_update");
    expect(types).toContain("recovery_change");
    expect(types).toContain("race_result");

    const history = impacts.filter((i) => i.type === "race_history");
    const h1Hist = history.find((i: any) => i.horseId === "h1") as any;
    const h2Hist = history.find((i: any) => i.horseId === "h2") as any;
    expect(h1Hist.raceHistoryEntry.raceFormat).toBe("hurdle");
    expect(h2Hist.raceHistoryEntry.raceFormat).toBe("hurdle");
    expect(h2Hist.raceHistoryEntry.dnfReason).toBe("fell");
    // Fallen runner earns nothing even inside the prize split
    expect(h2Hist.raceHistoryEntry.purseEarned).toBe(0);
    expect(h1Hist.raceHistoryEntry.purseEarned).toBeGreaterThan(0);
  });

  it("flat races still emit pace_sample and beyer_update", () => {
    const race: Race = { ...mkJumpRace(), discipline: "flat", distance: 1600 };
    const horses = [mkHorse("h1"), mkHorse("h2")];
    const result = [
      { horseId: "h1", position: 1, time: 95.2 },
      { horseId: "h2", position: 2, time: 96.0 },
    ];
    const impacts = generateRaceImpacts({
      race,
      result,
      runners: [{ horseId: "h1" }, { horseId: "h2" }],
      horses,
      jockeys: [],
      newDay: 10,
      calibratedPars: { 1600: 90 },
    });
    const types = impacts.map((i) => i.type);
    expect(types).toContain("pace_sample");
    expect(types).toContain("beyer_update");
    const h1Hist = impacts.find((i: any) => i.type === "race_history" && i.horseId === "h1") as any;
    expect(h1Hist.raceHistoryEntry.raceFormat).toBe("flat");
  });

  it("fallen runners roll elevated injury risk (fell vs completed)", () => {
    // Injury elevation is applied via rollForInjury risk multiplier — assert the
    // impact surface: a fell race with seeded rng can produce an injury where a
    // completed run with the same seed does not. Statistical, run enough trials.
    const race = mkJumpRace();
    let fellInjuries = 0;
    let cleanInjuries = 0;
    for (let seed = 0; seed < 40; seed++) {
      const rngA = createRng(seed);
      const rngB = createRng(seed);
      const horses = [mkHorse("h1")];
      const fellImpacts = generateRaceImpacts({
        race,
        result: [{ horseId: "h1", position: 6, time: Infinity, dnfReason: "fell" as const }],
        runners: [{ horseId: "h1", dnfReason: "fell" as const }],
        horses,
        jockeys: [],
        newDay: 10,
        rng: rngA,
        calibratedPars: { 3300: 200 },
      });
      if (fellImpacts.some((i) => i.type === "injury")) fellInjuries++;
      const cleanImpacts = generateRaceImpacts({
        race: { ...race, discipline: "flat" },
        result: [{ horseId: "h1", position: 6, time: 245 }],
        runners: [{ horseId: "h1" }],
        horses,
        jockeys: [],
        newDay: 10,
        rng: rngB,
        calibratedPars: { 3300: 200 },
      });
      if (cleanImpacts.some((i) => i.type === "injury")) cleanInjuries++;
    }
    expect(fellInjuries).toBeGreaterThan(cleanInjuries);
  });
});
