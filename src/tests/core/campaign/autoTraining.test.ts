import { describe, it, expect } from "vitest";
import {
  AUTO_TRAIN_CASH_RESERVE,
  planAutoTraining,
} from "@/domains/campaign/simulation/autoTraining";
import type { Horse, Race } from "@/platform/game/types";
import { createTestHorse } from "@/tests/helpers";
import { asNpcStableId } from "@/shared/types/branded";
import { makeNpcOwned, makePlayerOwned } from "@/domains/horse/simulation/ownership";

function mkHorse(overrides: Partial<Horse> = {}): Horse {
  const base = createTestHorse({
    id: "h1",
    name: "Test Horse",
    age: 4,
    peakAge: 4,
    potential: 90,
    energy: 100,
    ownership: makePlayerOwned(),
    lifecycleStatus: "active",
  });
  return {
    ...base,
    stats: { ...base.stats, speed: 80, stamina: 60, acceleration: 75 },
    ...overrides,
  };
}

function mkRace(day: number, horseId = "h1"): Race {
  return {
    id: `r${day}`,
    name: "Test Race",
    day,
    distance: 1600,
    raceClass: "Allowance",
    entryFee: 300,
    purse: 6000,
    fieldSize: 8,
    entries: [{ horseId, ownership: makePlayerOwned() }],
    resolved: false,
  } as Race;
}

const plan = (horses: Horse[], races: Race[] = [], cash = 50_000) =>
  planAutoTraining({ horses, races, day: 10, cash });

describe("planAutoTraining", () => {
  it("works a fresh horse on the stat furthest below its potential", () => {
    const res = plan([mkHorse()]);
    expect(res).toHaveLength(1);
    expect(res[0]?.trainingType).toBe("stamina");
  });

  it("rests the horse on race day and the day before, and works it earlier", () => {
    expect(plan([mkHorse()], [mkRace(10)])).toHaveLength(0);
    expect(plan([mkHorse()], [mkRace(11)])).toHaveLength(0);
    expect(plan([mkHorse()], [mkRace(12)])).toHaveLength(1);
  });

  it("leaves a tired horse to recover", () => {
    expect(plan([mkHorse({ energy: 69 })])).toHaveLength(0);
    expect(plan([mkHorse({ energy: 70 })])).toHaveLength(1);
  });

  it("skips rival, retired and already-training horses", () => {
    expect(plan([mkHorse({ ownership: makeNpcOwned(asNpcStableId("s1")) })])).toHaveLength(0);
    expect(plan([mkHorse({ lifecycleStatus: "retired" })])).toHaveLength(0);
    expect(
      planAutoTraining({
        horses: [mkHorse()],
        races: [],
        day: 10,
        cash: 50_000,
        alreadyTraining: new Set(["h1"]),
      }),
    ).toHaveLength(0);
  });

  it("stops once every stat has reached the horse's potential", () => {
    const h = mkHorse();
    const maxed = { ...h, stats: { ...h.stats, speed: 90, stamina: 90, acceleration: 90 } };
    expect(plan([maxed])).toHaveLength(0);
  });

  it("never spends into the cash reserve", () => {
    const horses = [mkHorse(), mkHorse({ id: "h2" })];
    expect(plan(horses, [], AUTO_TRAIN_CASH_RESERVE + 74)).toHaveLength(0);
    expect(plan(horses, [], AUTO_TRAIN_CASH_RESERVE + 100)).toHaveLength(1);
  });
});
