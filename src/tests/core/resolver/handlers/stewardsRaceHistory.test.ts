/**
 * stewardsRaceHistory.test.ts — stewards outcomes are stamped onto the accused
 * horse's raceHistory entry so result surfaces keep a durable record after
 * races are pruned from state (ungraded races drop after 30 days).
 *
 * Covers all three stamp paths:
 *  - SystemHandler.stewards_inquiry / stewards_resolution (headless pipeline)
 *  - RacingHandler.race_result_adjustment (post-DQ re-rank)
 *  - store.addStewardsInquiry (interactive path — player-watched races bypass
 *    the impact pipeline entirely)
 */
import { describe, it, expect, beforeEach } from "vitest";
import { SystemHandler } from "@/platform/resolver/handlers/SystemHandler";
import { RacingHandler } from "@/platform/resolver/handlers/RacingHandler";
import { useGame } from "@/platform/game/store";
import type { GameState } from "@/platform/game/store/state";
import type { Race } from "@/platform/game/types";
import type { StewardsInquiry } from "@/domains/stewards/model/stewardTypes";
import type {
  StewardsInquiryImpact,
  StewardsResolutionImpact,
  RaceResultAdjustmentImpact,
} from "@/platform/resolver/impacts";
import { createTestHorse } from "@/tests/helpers/createTestHorse";
import { h2r, r2r } from "@/tests/helpers/sampleGameState";
import { asRaceId } from "@/shared/types/branded";
import { makePlayerOwned, makeUnowned } from "@/domains/horse/simulation/ownership";

const baseImpact = {
  id: "imp-1",
  intentId: "",
  day: 10,
  phase: "stewards",
  logLevel: "always" as const,
  reason: "test",
};

function horseWithHistory(raceId = "race-1") {
  return createTestHorse({
    id: "horse-A",
    raceHistory: [
      {
        raceId,
        raceName: "Test Race",
        position: 1,
        day: 9,
      },
    ],
  });
}

function makeInquiry(overrides: Partial<StewardsInquiry> = {}): StewardsInquiry {
  return {
    id: "inq-1",
    raceId: "race-1",
    day: 10,
    type: "interference",
    status: "pending",
    accusedHorseId: "horse-A",
    description: "Alleged interference",
    ...overrides,
  };
}

describe("SystemHandler — stewards raceHistory stamping", () => {
  it("stewards_inquiry stamps stewardsType on the accused horse's raceHistory entry", () => {
    const handler = new SystemHandler();
    const horse = horseWithHistory();
    const draft: any = structuredClone({
      horses: h2r([horse]),
      races: {},
      stewardsInquiries: [],
    });

    const impact: StewardsInquiryImpact = {
      ...baseImpact,
      type: "stewards_inquiry",
      inquiry: makeInquiry(),
    };
    handler.handle(draft, impact);

    const entry = draft.horses["horse-A"].raceHistory.find((e: any) => e.raceId === "race-1");
    expect(entry).toBeDefined();
    expect(entry.stewardsType).toBe("interference");
  });

  it("stewards_resolution stamps the final outcome on the raceHistory entry", () => {
    const handler = new SystemHandler();
    const horse = horseWithHistory();
    const draft: any = structuredClone({
      horses: h2r([horse]),
      races: {},
      stewardsInquiries: [makeInquiry()],
      day: 10,
    });

    const impact: StewardsResolutionImpact = {
      ...baseImpact,
      type: "stewards_resolution",
      inquiryId: "inq-1",
      outcome: "disqualification",
    };
    handler.handle(draft, impact);

    const entry = draft.horses["horse-A"].raceHistory.find((e: any) => e.raceId === "race-1");
    expect(entry.stewardsOutcome).toBe("disqualification");
    expect(entry.stewardsType).toBe("interference");
  });

  it("does not stamp a raceHistory entry for a different race", () => {
    const handler = new SystemHandler();
    const horse = horseWithHistory("race-other");
    const draft: any = structuredClone({
      horses: h2r([horse]),
      races: {},
      stewardsInquiries: [],
    });

    handler.handle(draft, { ...baseImpact, type: "stewards_inquiry", inquiry: makeInquiry() });

    const entry = draft.horses["horse-A"].raceHistory[0];
    expect(entry.stewardsType).toBeUndefined();
    expect(entry.stewardsOutcome).toBeUndefined();
  });
});

describe("RacingHandler — race_result_adjustment stamping", () => {
  it("stamps the inquiry outcome on the horse whose position worsened", () => {
    const handler = new RacingHandler();
    const dqHorse = horseWithHistory();
    const winner = createTestHorse({ id: "horse-B", raceHistory: [] });
    const race = {
      id: "race-1",
      resolved: true,
      result: [
        { horseId: "horse-A", position: 1, time: 96 },
        { horseId: "horse-B", position: 2, time: 96.5 },
      ],
      entries: [],
    } as unknown as Race;
    const draft: any = structuredClone({
      horses: h2r([dqHorse, winner]),
      races: r2r([race]),
      stewardsInquiries: [makeInquiry({ status: "resolved", outcome: "dq_placed_last" })],
    }) as GameState;

    const impact: RaceResultAdjustmentImpact = {
      ...baseImpact,
      type: "race_result_adjustment",
      raceId: "race-1" as any,
      originalResults: [
        { horseId: "horse-A" as any, position: 1, time: 96 },
        { horseId: "horse-B" as any, position: 2, time: 96.5 },
      ],
      adjustedResults: [
        { horseId: "horse-A" as any, position: 2, time: 96 },
        { horseId: "horse-B" as any, position: 1, time: 96.5 },
      ],
    };
    handler.handle(draft, impact);

    const entry = draft.horses["horse-A"].raceHistory.find((e: any) => e.raceId === "race-1");
    expect(entry.stewardsOutcome).toBe("dq_placed_last");
    expect(entry.stewardsType).toBe("interference");
  });
});

describe("store addStewardsInquiry — interactive-path stamping", () => {
  beforeEach(() => {
    useGame.setState({
      stewardsInquiries: [],
      inbox: [],
      horses: h2r([horseWithHistory()]),
      races: {
        [asRaceId("race-1")]: {
          id: asRaceId("race-1"),
          name: "Test Race",
          day: 10,
          resolved: true,
          entries: [
            { horseId: "horse-A", ownership: makePlayerOwned() },
            { horseId: "horse-B", ownership: makeUnowned() },
          ],
        } as unknown as Race,
      },
      day: 10,
    });
  });

  it("stamps stewardsType/stewardsOutcome on the accused horse's raceHistory entry", () => {
    useGame.getState().addStewardsInquiry(makeInquiry({ status: "resolved", outcome: "warning" }));
    const entry = useGame
      .getState()
      .horses["horse-A"].raceHistory.find((e) => e.raceId === "race-1");
    expect(entry?.stewardsType).toBe("interference");
    expect(entry?.stewardsOutcome).toBe("warning");
  });
});
