/**
 * racesDeadlineMail.test.ts — the "Race Deadline" campaign mail tells the
 * player the race's grade, distance, surface and purse, not just its name.
 */
import { describe, it, expect } from "vitest";
import { racesPhase } from "@/platform/time/phases/races";
import { createTestHorse } from "@/tests/helpers/createTestHorse";
import { makeGameState, h2r, r2r } from "@/tests/helpers/sampleGameState";
import { createMockPipelineContext } from "@/tests/helpers/testTypes";
import { createRng } from "@/shared/common/rng";
import type { GameState, Race, HorseCampaign } from "@/platform/game/types";
import type { InboxImpact } from "@/platform/resolver/impacts";

const newDay = 101;

const makeRace = (overrides: Partial<Race> = {}): Race =>
  ({
    id: "race-target",
    name: "Kentucky Derby",
    day: newDay + 7, // deadline mail fires exactly 7 days out
    distance: 2000,
    raceClass: "Stakes",
    entryFee: 5000,
    purse: 300000,
    fieldSize: 12,
    surface: "Dirt",
    resolved: false,
    entries: [],
    graded: { key: "kentucky-derby", grade: "G1", track: "Churchill", surface: "Dirt" },
    ...overrides,
  }) as unknown as Race;

const makeCampaign = (horseId: string): HorseCampaign =>
  ({
    horseId,
    goalType: "chase_g1",
    targetRaceKey: "kentucky-derby",
    autoManaged: true,
    createdDay: 1,
    lastReviewedDay: 90,
    flags: [],
    confirmedAptitudes: {
      surfaceStarts: { Turf: 0, Dirt: 0, Synthetic: 0 },
      distanceBandStarts: { sprint: 0, mile: 0, intermediate: 0, staying: 0 },
    },
    slots: [
      {
        dayTarget: newDay + 7,
        dayWindow: 0,
        raceId: "race-target",
        raceKey: "kentucky-derby",
        role: "target",
        status: "planned",
      },
    ],
  }) as unknown as HorseCampaign;

describe("racesPhase — race deadline mail includes race details", () => {
  it("names grade, distance, surface and purse in the body", () => {
    const horse = createTestHorse({ id: "h1", name: "Contender" });
    const race = makeRace();
    const state = {
      ...makeGameState({ day: newDay }),
      horses: h2r([horse]),
      races: r2r([race]),
      campaigns: [makeCampaign("h1")],
    } as GameState;

    const context = createMockPipelineContext({
      state,
      newDay,
      previousDay: newDay - 1,
      dailyRng: createRng(7),
    });

    const result = racesPhase.execute(context);
    const mail = result.impacts.find(
      (i): i is InboxImpact =>
        i.type === "inbox_message" && i.message?.title?.includes("Race Deadline"),
    );

    expect(mail).toBeDefined();
    expect(mail!.message.body).toContain("G1");
    expect(mail!.message.body).toContain("2000");
    expect(mail!.message.body).toContain("Dirt");
    expect(mail!.message.body).toContain("300,000");
  });
});
