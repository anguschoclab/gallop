/**
 * campaignWithdrawal.test.ts — deleting or replacing a campaign withdraws the
 * horse's race entries for races that were targeted by the campaign's slots.
 *
 * The store mutates `campaigns` before the intent resolves, so the prior slots
 * ride on the intent as `previousSlots`. managementResolution emits
 * `race_withdrawal` impacts for slot-matched unresolved races; the existing
 * RacingHandler splices the entry and refunds the fee.
 */
import { describe, it, expect } from "vitest";
import { managementResolutionPhase } from "@/platform/time/phases/managementResolution";
import { createTestHorse } from "@/tests/helpers/createTestHorse";
import { makeGameState, h2r, r2r } from "@/tests/helpers/sampleGameState";
import { createMockPipelineContext } from "@/tests/helpers/testTypes";
import { createRng } from "@/shared/common/rng";
import type { GameState, Race } from "@/platform/game/types";
import type { CampaignDeletionIntent, CampaignCreationIntent } from "@/platform/resolver/intents";
import type { CampaignRaceSlot } from "@/domains/calendar/model/campaignTypes";
import type { RaceWithdrawalImpact } from "@/platform/resolver/impacts";
import { makePlayerOwned } from "@/domains/horse/simulation/ownership";

const makeSlot = (overrides: Partial<CampaignRaceSlot> = {}): CampaignRaceSlot => ({
  dayTarget: 20,
  dayWindow: 5,
  role: "target",
  status: "planned",
  ...overrides,
});

const makeRace = (overrides: Partial<Race> = {}): Race =>
  ({
    id: "race-1",
    name: "Target Stakes",
    day: 20,
    distance: 1600,
    raceClass: "Stakes",
    entryFee: 1500,
    purse: 50000,
    fieldSize: 12,
    resolved: false,
    cancelled: false,
    entries: [{ horseId: "h1", ownership: makePlayerOwned() }],
    ...overrides,
  }) as unknown as Race;

const deletionIntent = (previousSlots?: CampaignRaceSlot[]): CampaignDeletionIntent => ({
  id: "i-del",
  day: 10,
  type: "campaign_deletion",
  entityId: "h1",
  source: "player",
  priority: 100,
  horseId: "h1",
  previousSlots,
});

const creationIntent = (
  overrides: Partial<CampaignCreationIntent> = {},
): CampaignCreationIntent => ({
  id: "i-new",
  day: 10,
  type: "campaign_creation",
  entityId: "h1",
  source: "player",
  priority: 100,
  horseId: "h1",
  goalType: "free_run",
  ...overrides,
});

describe("campaign withdrawal on deletion/switch", () => {
  const makeContext = (state: GameState, intents: any[]) => ({
    ...createMockPipelineContext({ state, intents, newDay: 10 }),
    dailyRng: createRng(42),
  });

  it("emits race_withdrawal for each slot-matched unresolved race on deletion", () => {
    const race = makeRace();
    const horse = createTestHorse({ id: "h1" });
    const state = {
      ...makeGameState({ day: 10 }),
      horses: h2r([horse]),
      races: r2r([race]),
    } as GameState;

    const result = managementResolutionPhase.execute(
      makeContext(state, [deletionIntent([makeSlot({ raceId: "race-1", status: "entered" })])]),
    );

    const withdrawals = result.impacts.filter(
      (i): i is RaceWithdrawalImpact => i.type === "race_withdrawal",
    );
    expect(withdrawals).toHaveLength(1);
    expect(withdrawals[0].raceId).toBe("race-1");
    expect(withdrawals[0].horseId).toBe("h1");
    expect(withdrawals[0].refundAmount).toBe(1500);
  });

  it("matches graded races via slot.raceKey → race.graded.key", () => {
    const race = makeRace({
      id: "race-graded",
      graded: { key: "kentucky-derby", grade: "G1", track: "Churchill", surface: "Dirt" },
    });
    const horse = createTestHorse({ id: "h1" });
    const state = {
      ...makeGameState({ day: 10 }),
      horses: h2r([horse]),
      races: r2r([race]),
    } as GameState;

    const result = managementResolutionPhase.execute(
      makeContext(state, [
        deletionIntent([makeSlot({ raceKey: "kentucky-derby", status: "entered" })]),
      ]),
    );

    const withdrawals = result.impacts.filter((i) => i.type === "race_withdrawal");
    expect(withdrawals).toHaveLength(1);
    expect((withdrawals[0] as RaceWithdrawalImpact).raceId).toBe("race-graded");
  });

  it("does not withdraw resolved or cancelled races", () => {
    const resolvedRace = makeRace({ id: "race-resolved", resolved: true });
    const cancelledRace = makeRace({ id: "race-cancelled", cancelled: true });
    const horse = createTestHorse({ id: "h1" });
    const state = {
      ...makeGameState({ day: 10 }),
      horses: h2r([horse]),
      races: r2r([resolvedRace, cancelledRace]),
    } as GameState;

    const result = managementResolutionPhase.execute(
      makeContext(state, [
        deletionIntent([
          makeSlot({ raceId: "race-resolved", status: "entered" }),
          makeSlot({ raceId: "race-cancelled", status: "entered" }),
        ]),
      ]),
    );

    expect(result.impacts.filter((i) => i.type === "race_withdrawal")).toHaveLength(0);
  });

  it("leaves entries in races not referenced by any previous slot alone", () => {
    const manualRace = makeRace({ id: "race-manual" });
    const horse = createTestHorse({ id: "h1" });
    const state = {
      ...makeGameState({ day: 10 }),
      horses: h2r([horse]),
      races: r2r([manualRace]),
    } as GameState;

    // Slot references a different race id — manual entry must survive.
    const result = managementResolutionPhase.execute(
      makeContext(state, [deletionIntent([makeSlot({ raceId: "race-other", status: "entered" })])]),
    );

    expect(result.impacts.filter((i) => i.type === "race_withdrawal")).toHaveLength(0);
  });

  it("does not withdraw when the race has no entry for the horse", () => {
    const race = makeRace({ entries: [] });
    const horse = createTestHorse({ id: "h1" });
    const state = {
      ...makeGameState({ day: 10 }),
      horses: h2r([horse]),
      races: r2r([race]),
    } as GameState;

    const result = managementResolutionPhase.execute(
      makeContext(state, [deletionIntent([makeSlot({ raceId: "race-1", status: "planned" })])]),
    );

    expect(result.impacts.filter((i) => i.type === "race_withdrawal")).toHaveLength(0);
  });

  it("emits no withdrawals when previousSlots is absent", () => {
    const race = makeRace();
    const horse = createTestHorse({ id: "h1" });
    const state = {
      ...makeGameState({ day: 10 }),
      horses: h2r([horse]),
      races: r2r([race]),
    } as GameState;

    const result = managementResolutionPhase.execute(
      makeContext(state, [deletionIntent(undefined)]),
    );

    expect(result.impacts.filter((i) => i.type === "race_withdrawal")).toHaveLength(0);
  });

  it("on switch, withdraws only races dropped between previous and new slots", () => {
    const keptRace = makeRace({ id: "race-kept" });
    const droppedRace = makeRace({ id: "race-dropped" });
    const horse = createTestHorse({ id: "h1" });
    const state = {
      ...makeGameState({ day: 10 }),
      horses: h2r([horse]),
      races: r2r([keptRace, droppedRace]),
    } as GameState;

    const result = managementResolutionPhase.execute(
      makeContext(state, [
        creationIntent({
          previousSlots: [
            makeSlot({ raceId: "race-kept", status: "entered" }),
            makeSlot({ raceId: "race-dropped", status: "entered" }),
          ],
          slots: [makeSlot({ raceId: "race-kept", status: "planned" })],
        }),
      ]),
    );

    const withdrawals = result.impacts.filter(
      (i): i is RaceWithdrawalImpact => i.type === "race_withdrawal",
    );
    expect(withdrawals).toHaveLength(1);
    expect(withdrawals[0].raceId).toBe("race-dropped");
  });

  it("still emits the campaign_deletion impact itself", () => {
    const horse = createTestHorse({ id: "h1" });
    const state = {
      ...makeGameState({ day: 10 }),
      horses: h2r([horse]),
      races: {},
    } as GameState;

    const result = managementResolutionPhase.execute(makeContext(state, [deletionIntent([])]));

    expect(result.impacts).toContainEqual(
      expect.objectContaining({ type: "campaign_deletion", horseId: "h1" }),
    );
  });
});
