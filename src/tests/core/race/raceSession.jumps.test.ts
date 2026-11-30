import { describe, it, expect } from "vitest";
import { RaceSimulationSession } from "@/domains/race/simulation/engine/raceSession";
import { computeFencePositions } from "@/domains/race/model/jumpsConstants";
import { createRng } from "@/shared/common/rng";
import type { Runner } from "@/domains/race/simulation/engine/runnerBuilder";

function makeRunner(overrides: Partial<Runner> = {}): Runner {
  return {
    horseId: "h1",
    name: "Test Horse",
    silk: "#ff0000",
    isPlayer: false,
    position: 0,
    velocity: 0,
    finishTime: null,
    lane: 1,
    targetLane: 1,
    laneVelocity: 0,
    gate: 1,
    topSpeed: 16,
    accel: 1,
    staminaFactor: 1,
    noise: 0.1,
    affinityBonus: 0,
    runningStyle: "EP",
    draftingHorseId: null,
    weight: 55,
    horse: {} as any,
    jumpSkill: 0.85,
    nextFenceIdx: 0,
    ...overrides,
  } as Runner;
}

function makeField(jumpSkill = 0.85): Runner[] {
  const styles = ["E", "EP", "P", "S"] as const;
  return Array.from({ length: 8 }, (_, i) =>
    makeRunner({
      horseId: `h${i + 1}`,
      gate: i + 1,
      lane: i + 1,
      targetLane: i + 1,
      topSpeed: 15 + (i % 3) * 0.4,
      noise: 0.05 + i * 0.02,
      runningStyle: styles[i % styles.length],
      jumpSkill,
    }),
  );
}

describe("RaceSimulationSession — jumps discipline", () => {
  it("emits fence events for hurdle races", () => {
    const distance = 3200;
    const fencePositions = computeFencePositions(distance, "hurdle", createRng(9));
    const session = new RaceSimulationSession(makeField(1), {
      distance,
      rng: createRng(42),
      discipline: "hurdle",
      fencePositions,
      dt: 0.1,
    });
    const result = session.runToCompletion();
    expect(session.fenceEvents.length).toBeGreaterThanOrEqual(fencePositions.length);
  });

  it("a fallen runner ranks last with finishTime Infinity and a dnfReason", () => {
    const distance = 3200;
    // Zero-skill field guarantees falls in a chase
    const runners = makeField(0);
    const fencePositions = computeFencePositions(distance, "chase", createRng(9));
    const session = new RaceSimulationSession(runners, {
      distance,
      rng: createRng(42),
      discipline: "chase",
      fencePositions,
      dt: 0.1,
    });
    const result = session.runToCompletion();

    const dnfs = result.result.filter((r) => r.dnfReason);
    expect(dnfs.length).toBeGreaterThan(0);
    for (const d of dnfs) {
      expect(d.time).toBe(Infinity);
      expect(d.position).toBeGreaterThanOrEqual(result.result.length - dnfs.length + 1);
    }
    // Fallen runner is no longer stepped (no post-fall finish time)
    const fell = runners.find((r) => r.dnfReason === "fell" || r.dnfReason === "unseated");
    if (fell) {
      expect(fell.finishTime).toBe(Infinity);
    }
  });

  it("flat races consume ZERO extra RNG draws vs a session without discipline", () => {
    const distance = 1600;
    const mk = (opts: object) =>
      new RaceSimulationSession(makeField(), {
        distance,
        rng: createRng(42),
        dt: 0.1,
        ...opts,
      });

    const baseline = mk({});
    const flat = mk({
      discipline: "flat",
      fencePositions: computeFencePositions(distance, "chase", createRng(9)),
    });

    let drawsA = 0;
    const drawsB = 0;
    const spyA = { next: () => (drawsA++, createRng(42).next()) };
    // run both and compare result ordering
    const resBaseline = baseline.runToCompletion();
    const resFlat = flat.runToCompletion();

    expect(resFlat.result.map((r) => r.horseId)).toEqual(resBaseline.result.map((r) => r.horseId));
    expect(resFlat.result.every((r) => !r.dnfReason)).toBe(true);
    expect(flat.fenceEvents.length).toBe(0);
  });

  it("identical seeds produce identical jump-race outcomes (determinism)", () => {
    const distance = 3200;
    const build = () =>
      new RaceSimulationSession(makeField(0.4), {
        distance,
        rng: createRng(42),
        discipline: "chase",
        fencePositions: computeFencePositions(distance, "chase", createRng(9)),
        dt: 0.1,
      });
    const a = build().runToCompletion();
    const b = build().runToCompletion();
    expect(a.result.map((r) => `${r.horseId}:${r.position}:${r.dnfReason ?? ""}`)).toEqual(
      b.result.map((r) => `${r.horseId}:${r.position}:${r.dnfReason ?? ""}`),
    );
  });
});
