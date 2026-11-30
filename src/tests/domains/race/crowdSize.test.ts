/**
 * crowdSize.test.ts — derived attendance estimate from purse plus the star
 * power of the entered horses (fanCount) and jockeys (fame). Pure function —
 * no state, no RNG.
 */
import { describe, it, expect } from "vitest";
import {
  computeCrowdSize,
  crowdForRace,
  CROWD_BASE,
  CROWD_PURSE_RATE,
  CROWD_FAN_CAP,
  CROWD_FAN_RATE,
  CROWD_JOCKEY_FAME_RATE,
} from "@/domains/race/model/crowdSize";
import { createTestHorse, createTestNpcHorse } from "@/tests/helpers/createTestHorse";
import { createTestJockey } from "@/tests/helpers/createTestJockey";
import type { Race } from "@/platform/game/types";
import { makePlayerOwned, makeNpcOwned } from "@/domains/horse/simulation/ownership";
import { asHorseId, asJockeyId, asNpcStableId, asRaceId } from "@/shared/types/branded";

const round100 = (n: number) => Math.round(n / 100) * 100;

describe("computeCrowdSize", () => {
  it("returns the base crowd for an empty cheap race", () => {
    expect(computeCrowdSize(0, [])).toBe(round100(CROWD_BASE));
  });

  it("scales with purse", () => {
    const expected = round100(CROWD_BASE + 1_000_000 * CROWD_PURSE_RATE);
    expect(computeCrowdSize(1_000_000, [])).toBe(expected);
  });

  it("adds fan interest per attendee, capped at CROWD_FAN_CAP", () => {
    const attendees = [{ fanCount: 20_000 }];
    const expected = round100(CROWD_BASE + 20_000 * CROWD_FAN_RATE);
    expect(computeCrowdSize(0, attendees)).toBe(expected);

    // A superstar far above the cap contributes only the capped share.
    const superstar = computeCrowdSize(0, [{ fanCount: 9_999_999 }]);
    const capped = computeCrowdSize(0, [{ fanCount: CROWD_FAN_CAP }]);
    expect(superstar).toBe(capped);
  });

  it("adds jockey fame per attendee", () => {
    const expected = round100(CROWD_BASE + 80 * CROWD_JOCKEY_FAME_RATE);
    expect(computeCrowdSize(0, [{ jockeyFame: 80 }])).toBe(expected);
  });

  it("tolerates missing fanCount/jockeyFame fields", () => {
    expect(computeCrowdSize(10_000, [{}, { fanCount: undefined }])).toBe(
      round100(CROWD_BASE + 10_000 * CROWD_PURSE_RATE),
    );
  });

  it("rounds to the nearest 100", () => {
    const result = computeCrowdSize(1234, [{ fanCount: 777, jockeyFame: 33 }]);
    expect(result % 100).toBe(0);
  });
});

describe("crowdForRace", () => {
  it("builds attendees from race entries via the lookup maps", () => {
    const star = createTestHorse({ id: "h-star", fanCount: 40_000 });
    const npc = createTestNpcHorse({ id: "h-npc", fanCount: 10_000 });
    const jockey = createTestJockey({ id: asJockeyId("j1"), fame: 60 });

    const race = {
      id: asRaceId("r1"),
      purse: 100_000,
      entries: [
        { horseId: asHorseId("h-star"), ownership: makePlayerOwned(), jockeyId: asJockeyId("j1") },
        {
          horseId: asHorseId("h-npc"),
          ownership: makeNpcOwned(asNpcStableId("s1")),
        },
      ],
    } as unknown as Race;

    const horseById = new Map([
      [star.id, star],
      [npc.id, npc],
    ]);
    const jockeyById = new Map([[jockey.id, jockey]]);

    const expected = round100(
      CROWD_BASE +
        100_000 * CROWD_PURSE_RATE +
        (40_000 + 10_000) * CROWD_FAN_RATE +
        60 * CROWD_JOCKEY_FAME_RATE,
    );
    expect(crowdForRace(race, horseById, jockeyById)).toBe(expected);
  });

  it("tolerates entries whose horses are missing from the map", () => {
    const race = {
      id: asRaceId("r1"),
      purse: 50_000,
      entries: [{ horseId: asHorseId("ghost"), ownership: makePlayerOwned() }],
    } as unknown as Race;

    expect(crowdForRace(race, new Map(), new Map())).toBe(
      round100(CROWD_BASE + 50_000 * CROWD_PURSE_RATE),
    );
  });
});
