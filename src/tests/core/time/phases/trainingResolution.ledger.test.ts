import { describe, it, expect } from "vitest";
import { trainingResolutionPhase } from "@/platform/time/phases/trainingResolution";
import { createRng } from "@/shared/common/rng";
import { createTestHorse } from "@/tests/helpers/createTestHorse";
import type { PipelineContext } from "@/platform/time/pipeline";
import type { GameState } from "@/platform/game/types";
import { createDefaultGameState } from "@/platform/game/store/state";
import type { TrainingIntent } from "@/platform/resolver/intents";
import type { CashImpact } from "@/platform/resolver/impacts";
import { h2r } from "@/tests/helpers/sampleGameState";
import { makeNpcOwned, makeUnowned, PLAYER_OWNER_ID } from "@/domains/horse/simulation/ownership";
import { asNpcStableId } from "@/shared/types/branded";

function run(state: GameState, intents: TrainingIntent[]) {
  const context: PipelineContext = {
    previousDay: 0,
    newDay: 1,
    state,
    logs: [],
    dailyRng: createRng(12345),
    intents,
    impacts: [],
    impactLog: [],
    horseMap: new Map(Object.values(state.horses).map((h) => [h.id, h])),
    raceMap: new Map(),
    stableMap: new Map(),
    jockeyMap: new Map(),
  };
  return trainingResolutionPhase.execute(context);
}

function intent(horseId: string, trainingType: TrainingIntent["trainingType"]): TrainingIntent {
  return {
    id: `intent-${horseId}`,
    day: 1,
    type: "training",
    entityId: horseId,
    priority: 100,
    source: "player",
    horseId,
    trainingType,
  };
}

describe("trainingResolutionPhase money ledger", () => {
  it("records each paid workout as an expense with its type and a running balance", () => {
    const state: GameState = { ...createDefaultGameState(), day: 1, cash: 10000 };
    state.horses = h2r([
      createTestHorse({ id: "a", name: "Ember", energy: 80 }),
      createTestHorse({ id: "b", name: "Flint", energy: 80 }),
    ]);

    const result = run(state, [intent("a", "speed"), intent("b", "speed")]);
    const workouts = (result.state.transactions ?? []).filter((t) => t.subcategory === "training");

    expect(workouts.map((t) => [t.horseId, t.amount, t.balanceAfter])).toEqual([
      ["a", -75, 9925],
      ["b", -75, 9850],
    ]);
    expect(workouts[0]?.workout?.type).toBe("speed");
    expect(workouts[0]?.workout?.energy).toBe(-18);
  });

  it("records no expense for a rest day", () => {
    const state: GameState = { ...createDefaultGameState(), day: 1, cash: 10000 };
    state.horses = h2r([createTestHorse({ id: "a", energy: 80 })]);

    const result = run(state, [intent("a", "rest")]);

    expect(result.state.transactions ?? []).toHaveLength(0);
  });

  it("never bills the player for an unowned horse's workout", () => {
    const state: GameState = { ...createDefaultGameState(), day: 1, cash: 10000 };
    state.horses = h2r([createTestHorse({ id: "u", energy: 80, ownership: makeUnowned() })]);

    const result = run(state, [intent("u", "speed")]);
    const cash = result.impacts.filter((i) => i.type === "cash_change") as CashImpact[];

    expect(result.state.transactions ?? []).toHaveLength(0);
    expect(cash.map((c) => c.entityId)).toEqual(["unowned"]);
  });

  it("keeps running training totals for the player and for each rival stable", () => {
    const state: GameState = { ...createDefaultGameState(), day: 1, cash: 10000 };
    state.horses = h2r([
      createTestHorse({ id: "a", energy: 80 }),
      createTestHorse({ id: "b", energy: 80 }),
      createTestHorse({ id: "n", energy: 80, ownership: makeNpcOwned(asNpcStableId("rival-1")) }),
      createTestHorse({ id: "u", energy: 80, ownership: makeUnowned() }),
    ]);
    state.stableTraining = { "rival-1": { workouts: 2, spend: 150, gain: 3 } };

    const result = run(state, [
      intent("a", "speed"),
      intent("b", "rest"),
      intent("n", "speed"),
      intent("u", "speed"),
    ]);
    const tally = result.state.stableTraining ?? {};

    expect(Object.keys(tally).sort()).toEqual([PLAYER_OWNER_ID, "rival-1"].sort());
    expect(tally[PLAYER_OWNER_ID]).toMatchObject({ workouts: 1, spend: 75 });
    expect(tally["rival-1"]).toMatchObject({ workouts: 3, spend: 225 });
    expect(tally["rival-1"]?.gain).toBeGreaterThanOrEqual(3);
  });
});
