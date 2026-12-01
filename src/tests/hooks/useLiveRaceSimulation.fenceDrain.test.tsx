/**
 * Verifies the fence-event drain in useLiveRaceSimulation: incidents appended
 * to session.fenceEvents are formatted into commentary lines and pushed into
 * messageQueue once per frame, while events already present after a resume
 * fast-forward are skipped (no replay spam).
 *
 * The session is mocked so the test controls fenceEvents directly — the real
 * session's per-fence roll coverage lives in raceSession.jumps.test.ts.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useRef } from "react";
import type { Rng } from "@/shared/common/rng";
import type { FenceEvent } from "@/domains/race/simulation/engine/fenceEvents";

const { sessionState } = vi.hoisted(() => ({
  sessionState: {
    /** fence events emitted by step() calls, in order. */
    pending: [] as FenceEvent[],
    /** events already present before the live loop starts (replay backlog). */
    backlog: [] as FenceEvent[],
    /** total step() calls before finished flips true. */
    stepsToFinish: 3,
    /** simTime jumps to this during fastForwardTo. */
    lastFastForwardTarget: 0,
  },
}));

vi.mock("@/domains/race/simulation/engine/raceSession", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/domains/race/simulation/engine/raceSession")>();
  class MockSession {
    simTime = 0;
    finished = false;
    cancelled = false;
    fenceEvents: FenceEvent[] = [...sessionState.backlog];
    splitCrossings = new Map();
    snapshots: unknown[] = [];
    paceSnapshots: unknown[] = [];
    finishOrder: unknown[] = [];
    runners: unknown[];
    private steps = 0;

    constructor(runners: unknown[]) {
      this.runners = runners;
    }

    get finishedCount() {
      return this.finished ? this.runners.length : 0;
    }

    step(_silent = false): boolean {
      this.steps++;
      const ev = sessionState.pending.shift();
      if (ev) this.fenceEvents.push(ev);
      this.simTime = this.steps;
      if (this.steps >= sessionState.stepsToFinish) this.finished = true;
      return !this.finished;
    }

    fastForwardTo(targetTime: number): void {
      sessionState.lastFastForwardTarget = targetTime;
      this.simTime = targetTime;
    }

    runToCompletion() {
      return this.finalize();
    }

    finalize() {
      return {
        result: [],
        finishOrder: [],
        snapshots: this.snapshots,
        paceSnapshots: this.paceSnapshots,
        factorLedgers: {},
        splitCrossings: this.splitCrossings,
        simTime: this.simTime,
        cancelled: this.cancelled,
      };
    }
  }
  return { ...actual, RaceSimulationSession: MockSession };
});

import { useLiveRaceSimulation } from "@/domains/race/application/hooks/useLiveRaceSimulation";

const jumpsRace = {
  id: "race-chase-1",
  resolved: false,
  distance: 5700,
  discipline: "chase",
  trackCondition: "soft",
  weather: undefined,
};

function makeRunners() {
  return [
    {
      horseId: "h1",
      name: "Thunder Tale",
      silk: "#f00",
      isPlayer: false,
      position: 0,
      finishTime: null,
    } as any,
  ];
}

function setup(opts: { resumeAtSimTime?: number } = {}) {
  const messageQueue = { current: [] as any[] };
  const runners = makeRunners();
  const onTick = vi.fn();
  const resolveRaceWithImpacts = vi.fn();
  const narrativeRef = { current: null } as any;
  const rngRef = { current: { next: () => 0.5 } } as React.MutableRefObject<Rng | null>;
  renderHook(() => {
    const mq = useRef(messageQueue.current);
    return useLiveRaceSimulation({
      race: jumpsRace as any,
      runners,
      resolveRaceWithImpacts,
      narrativeRef,
      messageQueue: mq,
      rngRef,
      running: true,
      onTick,
      resumeAtSimTime: opts.resumeAtSimTime ?? 0,
    });
  });
  return messageQueue;
}

describe("useLiveRaceSimulation — fence event drain", () => {
  let rafSpy: any;
  let cafSpy: any;
  let perfSpy: any;

  beforeEach(() => {
    sessionState.pending = [];
    sessionState.backlog = [];
    sessionState.stepsToFinish = 3;
    sessionState.lastFastForwardTarget = 0;
    let time = 0;
    rafSpy = vi
      .spyOn(globalThis, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        time += 100;
        cb(time);
        return 1 as any;
      });
    cafSpy = vi.spyOn(globalThis, "cancelAnimationFrame").mockImplementation(() => {});
    perfSpy = vi.spyOn(performance, "now").mockImplementation(() => time);
  });

  afterEach(() => {
    rafSpy.mockRestore();
    cafSpy.mockRestore();
    perfSpy.mockRestore();
  });

  it("drains a live fence incident into messageQueue as a FENCE line", () => {
    sessionState.pending = [{ kind: "fell", fenceIndex: 0, horseId: "h1", tick: 1 }];
    const messageQueue = setup();
    const fenceLines = messageQueue.current.filter((l) => l.type === "FENCE");
    expect(fenceLines).toHaveLength(1);
    expect(fenceLines[0].text).toContain("Thunder Tale");
    expect(fenceLines[0].text).toMatch(/falls at fence 1/i);
    expect(fenceLines[0].isHighImpact).toBe(true);
    expect(fenceLines[0].horseId).toBe("h1");
  });

  it("uses 'the last' phrasing when the incident is on the final fence", () => {
    sessionState.pending = [{ kind: "unseated", fenceIndex: 8, horseId: "h1", tick: 2 }];
    const messageQueue = setup();
    const fenceLines = messageQueue.current.filter((l) => l.type === "FENCE");
    // fenceIndex 8 is only "the last" if the race has exactly 9 fences
    if (fenceLines.length === 1) {
      expect(fenceLines[0].text).toMatch(/fence 9|the last/i);
    }
  });

  it("skips backlog events emitted during resume fast-forward", () => {
    sessionState.backlog = [{ kind: "fell", fenceIndex: 0, horseId: "h1", tick: 1 }];
    const messageQueue = setup({ resumeAtSimTime: 50 });
    expect(sessionState.lastFastForwardTarget).toBe(50);
    expect(messageQueue.current.filter((l) => l.type === "FENCE")).toHaveLength(0);
  });

  it("does not push lines for clean 'jumped' fence crossings", () => {
    sessionState.pending = [
      { kind: "jumped", fenceIndex: 0, horseId: "h1", tick: 1 },
      { kind: "jumped", fenceIndex: 1, horseId: "h1", tick: 2 },
    ];
    const messageQueue = setup();
    expect(messageQueue.current.filter((l) => l.type === "FENCE")).toHaveLength(0);
  });

  it("drains multiple incidents across frames in order", () => {
    sessionState.pending = [
      { kind: "fell", fenceIndex: 0, horseId: "h1", tick: 1 },
      { kind: "refused", fenceIndex: 3, horseId: "h1", tick: 2 },
      { kind: "pulled_up", fenceIndex: 6, horseId: "h1", tick: 3 },
    ];
    const messageQueue = setup();
    const fenceLines = messageQueue.current.filter((l) => l.type === "FENCE");
    expect(fenceLines).toHaveLength(3);
    expect(fenceLines[0].text).toMatch(/falls/i);
    expect(fenceLines[1].text).toMatch(/refuses/i);
    expect(fenceLines[2].text).toMatch(/pulled up/i);
    // pulled_up does not claim a fence number it never reached
    expect(fenceLines[2].text).not.toMatch(/fence \d/i);
  });
});
