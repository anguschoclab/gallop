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

  it("books no workout when every stat is within half a point of its ceiling", () => {
    const nearCap = mkHorse({
      stats: { ...mkHorse().stats, speed: 89.6, stamina: 89.7, acceleration: 90 },
    });
    expect(plan([nearCap])).toHaveLength(0);
    const roomForOne = mkHorse({
      stats: { ...mkHorse().stats, speed: 89.5, stamina: 89.7, acceleration: 90 },
    });
    expect(plan([roomForOne])[0]?.trainingType).toBe("speed");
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

  it("shares the daily cap across horses without changing the cash reserve", () => {
    const horses = [mkHorse(), mkHorse({ id: "h2" })];
    const run = (dailyCapRemaining: number) =>
      planAutoTraining({ horses, races: [], day: 10, cash: 50_000, dailyCapRemaining });
    expect(run(74)).toHaveLength(0);
    expect(run(75)).toHaveLength(1);
    expect(run(150)).toHaveLength(2);
    expect(run(0)).toHaveLength(0);
  });
});

describe("planAutoTraining with a training plan", () => {
  const run = (
    plan: {
      frequency: "off" | "every_third_day" | "every_other_day" | "daily";
      intensity: "light" | "standard" | "hard";
    },
    opts: { horse?: Partial<Horse>; last?: number; types?: string[] } = {},
  ) =>
    planAutoTraining({
      horses: [mkHorse(opts.horse)],
      races: [],
      day: 10,
      cash: 50_000,
      planFor: () => plan,
      ...(opts.last !== undefined ? { lastWorkoutDay: new Map([["h1", opts.last]]) } : {}),
      ...(opts.types ? { availableTypes: opts.types } : {}),
    });

  it("gives no workouts when the frequency is off", () => {
    expect(run({ frequency: "off", intensity: "standard" })).toHaveLength(0);
  });

  it("waits the plan's gap between workouts", () => {
    const everyOther = { frequency: "every_other_day", intensity: "standard" } as const;
    expect(run(everyOther, { last: 9 })).toHaveLength(0);
    expect(run(everyOther, { last: 8 })).toHaveLength(1);
    const third = { frequency: "every_third_day", intensity: "standard" } as const;
    expect(run(third, { last: 8 })).toHaveLength(0);
    expect(run(third, { last: 7 })).toHaveLength(1);
    expect(run({ frequency: "daily", intensity: "standard" }, { last: 9 })).toHaveLength(1);
  });

  it("sets the energy a horse needs by intensity: light 85, standard 70, hard 60", () => {
    const at = (energy: number, intensity: "light" | "standard" | "hard") =>
      run({ frequency: "daily", intensity }, { horse: { energy } }).length;
    expect([at(84, "light"), at(85, "light")]).toEqual([0, 1]);
    expect([at(69, "standard"), at(70, "standard")]).toEqual([0, 1]);
    expect([at(59, "hard"), at(60, "hard")]).toEqual([0, 1]);
  });

  it("uses harder or gentler workouts only when the facilities allow them", () => {
    const base = ["speed", "stamina", "acceleration", "rest"];
    const speedWeak = { stats: { ...mkHorse().stats, speed: 50, stamina: 80, acceleration: 80 } };
    const hard = { frequency: "daily", intensity: "hard" } as const;
    expect(run(hard, { horse: speedWeak, types: base })[0]?.trainingType).toBe("speed");
    expect(run(hard, { horse: speedWeak, types: [...base, "breeze"] })[0]?.trainingType).toBe(
      "breeze",
    );
    expect(run(hard, { horse: speedWeak, types: [...base, "breeze", "bullet"] })[0]).toMatchObject({
      trainingType: "bullet",
      cost: 100,
    });
    const light = { frequency: "daily", intensity: "light" } as const;
    expect(run(light, { types: [...base, "swimming"] })[0]?.trainingType).toBe("swimming");
  });
});
