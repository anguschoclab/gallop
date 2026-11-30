/**
 * trainingReport.test.ts — daily Training Report digest email.
 *
 * At the end of trainingResolution, one inbox_message impact summarises every
 * player-owned horse that had a training intent: what workout ran, each emitted
 * stat/energy delta with its reason, or the reason the workout was skipped
 * (low energy, recovering, retired). NPC-owned horses are excluded.
 */
import { describe, it, expect } from "vitest";
import { trainingResolutionPhase } from "@/platform/time/phases/trainingResolution";
import { createRng } from "@/shared/common/rng";
import { createTestHorse } from "@/tests/helpers/createTestHorse";
import type { PipelineContext } from "@/platform/time/pipeline";
import type { GameState } from "@/platform/game/types";
import { createDefaultGameState } from "@/platform/game/store/state";
import type { TrainingIntent } from "@/platform/resolver/intents";
import type { InboxImpact } from "@/platform/resolver/impacts";
import { h2r } from "@/tests/helpers/sampleGameState";
import { makeNpcOwned } from "@/domains/horse/simulation/ownership";
import { asNpcStableId } from "@/shared/types/branded";

const createTestState = (): GameState => ({
  ...createDefaultGameState(),
  day: 1,
  cash: 10000,
});

const createTestContext = (state: GameState, intents: TrainingIntent[] = []): PipelineContext => ({
  previousDay: 0,
  newDay: 1,
  state,
  logs: [],
  dailyRng: createRng(12345),
  intents,
  impacts: [],
  impactLog: [],
  horseMap: new Map(Object.values(state.horses).map((h) => [h.id, h])),
  raceMap: new Map(Object.values(state.races).map((r) => [r.id, r])),
  stableMap: new Map((state.npcStables ?? []).map((s) => [s.id, s])),
  jockeyMap: new Map((state.jockeys ?? []).map((j) => [j.id, j])),
});

const trainingIntent = (horseId: string, trainingType: TrainingIntent["trainingType"]) =>
  ({
    id: `intent-${horseId}`,
    day: 1,
    type: "training",
    entityId: horseId,
    priority: 100,
    source: "player",
    horseId: horseId as TrainingIntent["horseId"],
    trainingType,
  }) as TrainingIntent;

const reportOf = (impacts: any[]): InboxImpact | undefined =>
  impacts.find(
    (i): i is InboxImpact => i.type === "inbox_message" && i.message?.title === "Training Report",
  );

describe("trainingResolutionPhase — Training Report digest", () => {
  it("emits one Training Report inbox message when a player horse trains", () => {
    const horse = createTestHorse({ id: "h1", name: "Blaze", energy: 80 });
    const state = createTestState();
    state.horses = h2r([horse]);

    const result = trainingResolutionPhase.execute(
      createTestContext(state, [trainingIntent("h1", "speed")]),
    );

    const report = reportOf(result.impacts);
    expect(report).toBeDefined();
    expect(report!.message.category).toBe("system");
    expect(report!.message.priority).toBe("info");
    expect(report!.message.body).toContain("Blaze");
    expect(report!.message.body).toContain("speed");
  });

  it("includes change — reason lines for emitted deltas", () => {
    const horse = createTestHorse({ id: "h1", name: "Blaze", energy: 80 });
    const state = createTestState();
    state.horses = h2r([horse]);

    const result = trainingResolutionPhase.execute(
      createTestContext(state, [trainingIntent("h1", "speed")]),
    );

    const report = reportOf(result.impacts);
    // Energy delta is always emitted for non-rest workouts.
    expect(report!.message.body).toMatch(/energy\s*-\d+\s*—/);
  });

  it("records a skip reason when a player horse is too low on energy", () => {
    const horse = createTestHorse({ id: "h1", name: "Tired", energy: 5 });
    const state = createTestState();
    state.horses = h2r([horse]);

    const result = trainingResolutionPhase.execute(
      createTestContext(state, [trainingIntent("h1", "speed")]),
    );

    const report = reportOf(result.impacts);
    expect(report).toBeDefined();
    expect(report!.message.body).toContain("Tired");
    expect(report!.message.body).toContain("skipped");
    expect(report!.message.body).toContain("low energy");
  });

  it("records a skip reason for recovering horses", () => {
    const horse = createTestHorse({
      id: "h1",
      name: "Lame",
      energy: 90,
      healthStatus: "recovering",
    });
    const state = createTestState();
    state.horses = h2r([horse]);

    const result = trainingResolutionPhase.execute(
      createTestContext(state, [trainingIntent("h1", "speed")]),
    );

    const report = reportOf(result.impacts);
    expect(report).toBeDefined();
    expect(report!.message.body).toContain("recovering");
  });

  it("records a skip reason for retired horses", () => {
    const horse = createTestHorse({
      id: "h1",
      name: "Old Timer",
      energy: 90,
      lifecycleStatus: "retired",
    });
    const state = createTestState();
    state.horses = h2r([horse]);

    const result = trainingResolutionPhase.execute(
      createTestContext(state, [trainingIntent("h1", "speed")]),
    );

    const report = reportOf(result.impacts);
    expect(report).toBeDefined();
    expect(report!.message.body).toContain("retired");
  });

  it("excludes NPC-owned horses from the report", () => {
    const npc = createTestHorse({
      id: "npc-1",
      name: "Rival Horse",
      energy: 80,
      ownership: makeNpcOwned(asNpcStableId("stable-npc")),
    });
    const state = createTestState();
    state.horses = h2r([npc]);

    const result = trainingResolutionPhase.execute(
      createTestContext(state, [trainingIntent("npc-1", "speed")]),
    );

    const report = reportOf(result.impacts);
    if (report) {
      expect(report.message.body).not.toContain("Rival Horse");
    }
  });

  it("reports rest intents", () => {
    const horse = createTestHorse({ id: "h1", name: "Sleeper", energy: 60 });
    const state = createTestState();
    state.horses = h2r([horse]);

    const result = trainingResolutionPhase.execute(
      createTestContext(state, [trainingIntent("h1", "rest")]),
    );

    const report = reportOf(result.impacts);
    expect(report).toBeDefined();
    expect(report!.message.body).toContain("Sleeper");
    expect(report!.message.body).toContain("rest");
  });

  it("emits no report when there are no player training intents", () => {
    const state = createTestState();
    const result = trainingResolutionPhase.execute(createTestContext(state, []));
    expect(reportOf(result.impacts)).toBeUndefined();
  });
});
