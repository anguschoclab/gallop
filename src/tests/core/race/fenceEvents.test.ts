import { describe, it, expect } from "vitest";
import { processFenceCrossing, checkPullUp } from "@/domains/race/simulation/engine/fenceEvents";
import type { Runner } from "@/domains/race/simulation/engine/runnerBuilder";
import type { Rng } from "@/shared/common/rng";

function makeRunner(overrides: Partial<Runner> = {}): Runner {
  return {
    horseId: "h1",
    name: "Test Horse",
    silk: "#fff",
    isPlayer: false,
    position: 500,
    velocity: 12,
    finishTime: null,
    lane: 0,
    targetLane: 0,
    laneVelocity: 0,
    gate: 1,
    topSpeed: 16,
    accel: 1,
    staminaFactor: 0.8,
    noise: 0.1,
    affinityBonus: 0,
    runningStyle: "P",
    draftingHorseId: null,
    weight: 55,
    horse: {} as any,
    jumpSkill: 0.5,
    nextFenceIdx: 0,
    ...overrides,
  } as Runner;
}

/** A fixed-draw RNG for asserting outcome bands. */
function fixedRng(roll: number): Rng {
  return {
    next: () => roll,
    range: (a: number) => a,
    int: (a: number) => a,
    pick: <T>(xs: T[]) => xs[0],
    chance: () => false,
  } as unknown as Rng;
}

describe("processFenceCrossing — jump penalty", () => {
  it("always slows the runner, scaled by jumpSkill", () => {
    const poor = makeRunner({ jumpSkill: 0 });
    const good = makeRunner({ jumpSkill: 1 });
    processFenceCrossing(poor, 0, "hurdle", 1, new Set(), fixedRng(0.99), 10);
    processFenceCrossing(good, 0, "hurdle", 1, new Set(), fixedRng(0.99), 10);
    expect(poor.velocity).toBeLessThan(good.velocity);
    // Bounds: ~20% loss at skill 0, ~2% at skill 1
    expect(poor.velocity).toBeCloseTo(12 * 0.8, 1);
    expect(good.velocity).toBeCloseTo(12 * 0.98, 1);
  });

  it("emits a 'jumped' event on a clean clearance", () => {
    const r = makeRunner({ jumpSkill: 0.9 });
    const ev = processFenceCrossing(r, 2, "hurdle", 1, new Set(), fixedRng(0.99), 10);
    expect(ev).not.toBeNull();
    expect(ev!.kind).toBe("jumped");
    expect(ev!.fenceIndex).toBe(2);
    expect(ev!.horseId).toBe("h1");
  });
});

describe("processFenceCrossing — fall outcomes", () => {
  it("a rock-bottom roll DNFs the runner (fell or unseated)", () => {
    const r = makeRunner({ jumpSkill: 0 });
    const ev = processFenceCrossing(r, 0, "chase", 1, new Set(), fixedRng(0.0), 10);
    expect(ev).not.toBeNull();
    expect(["fell", "unseated"]).toContain(ev!.kind);
    expect(r.finishTime).toBe(Infinity);
    expect(["fell", "unseated"]).toContain(r.dnfReason);
  });

  it("perfect jumpSkill never falls", () => {
    const r = makeRunner({ jumpSkill: 1 });
    const ev = processFenceCrossing(r, 0, "chase", 1, new Set(), fixedRng(0.0), 10);
    expect(ev!.kind).toBe("jumped");
    expect(r.finishTime).toBeNull();
  });

  it("soft/heavy going (goingMul > 1) raises fall probability monotonically", () => {
    const firm = makeRunner({ jumpSkill: 0 });
    const soft = makeRunner({ jumpSkill: 0 });
    // roll sits between p(going 1.0) and p(going 1.4) at skill 0, chase
    const firmEv = processFenceCrossing(firm, 0, "chase", 1.0, new Set(), fixedRng(0.035), 10);
    const softEv = processFenceCrossing(soft, 0, "chase", 1.4, new Set(), fixedRng(0.035), 10);
    expect(firmEv!.kind).toBe("jumped");
    expect(["fell", "unseated"]).toContain(softEv!.kind);
  });

  it("chases are more dangerous than hurdles at equal skill", () => {
    const hurdle = makeRunner({ jumpSkill: 0 });
    const chase = makeRunner({ jumpSkill: 0 });
    const hEv = processFenceCrossing(hurdle, 0, "hurdle", 1, new Set(), fixedRng(0.02), 10);
    const cEv = processFenceCrossing(chase, 0, "chase", 1, new Set(), fixedRng(0.02), 10);
    expect(hEv!.kind).toBe("jumped");
    expect(["fell", "unseated"]).toContain(cEv!.kind);
  });

  it("refusal slows the runner without a DNF", () => {
    const r = makeRunner({ jumpSkill: 0.5 });
    // roll lands in the refusal band (above fall p, below refuse cutoff)
    const ev = processFenceCrossing(r, 0, "hurdle", 1, new Set(), fixedRng(0.012), 10);
    expect(ev!.kind).toBe("refused");
    expect(r.finishTime).toBeNull();
    expect(r.velocity).toBeLessThan(12 * 0.8); // bigger penalty than a clean jump
  });
});

describe("processFenceCrossing — brought down", () => {
  it("a runner can be brought down by a recent faller at the same fence", () => {
    const r = makeRunner({ jumpSkill: 1 }); // immune to normal falls
    const fallers = new Set(["other-horse"]);
    const ev = processFenceCrossing(r, 0, "chase", 1, fallers, fixedRng(0.0), 10);
    expect(ev!.kind).toBe("brought_down");
    expect(r.finishTime).toBe(Infinity);
    expect(r.dnfReason).toBe("brought_down");
  });

  it("no recent fallers → no brought-down roll", () => {
    const r = makeRunner({ jumpSkill: 1 });
    const ev = processFenceCrossing(r, 0, "chase", 1, new Set(), fixedRng(0.0), 10);
    expect(ev!.kind).toBe("jumped");
  });
});

describe("checkPullUp", () => {
  it("pulls up a blown-out horse late in a chase", () => {
    const r = makeRunner({ staminaFactor: 0.1 });
    const ev = checkPullUp(r, "chase", 0.7, fixedRng(0.0), 60);
    expect(ev).not.toBeNull();
    expect(ev!.kind).toBe("pulled_up");
    expect(r.finishTime).toBe(Infinity);
    expect(r.dnfReason).toBe("pulled_up");
  });

  it("does not pull up a horse with stamina left", () => {
    const r = makeRunner({ staminaFactor: 0.9 });
    expect(checkPullUp(r, "chase", 0.7, fixedRng(0.0), 60)).toBeNull();
  });

  it("does not pull up early in the race", () => {
    const r = makeRunner({ staminaFactor: 0.1 });
    expect(checkPullUp(r, "chase", 0.3, fixedRng(0.0), 20)).toBeNull();
  });

  it("never pulls up in a hurdle", () => {
    const r = makeRunner({ staminaFactor: 0.1 });
    expect(checkPullUp(r, "hurdle", 0.8, fixedRng(0.0), 60)).toBeNull();
  });
});
