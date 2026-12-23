import { describe, expect, it } from "vitest";
import { createTestHorse } from "@/tests/helpers";
import { makeNpcOwned } from "@/domains/horse/simulation/ownership";
import { asNpcStableId } from "@/shared/types/branded";
import { calculateOverallRating } from "@/domains/horse/simulation/stats";
import type { Horse } from "@/domains/horse/simulation/types";
import type { HorseDailySnapshot } from "@/domains/horse/simulation/dailyProgress";
import { buildProgressOverview, progressTrend } from "@/domains/stable/simulation/progressOverview";

const horse = (id: string, overrides: Partial<Horse> = {}): Horse =>
  createTestHorse({ id, name: id, ...overrides } as Partial<Horse>) as Horse;

const snap = (h: Horse, day: number, ovrOffset: number): HorseDailySnapshot => ({
  day,
  speed: 0,
  stamina: 0,
  acceleration: 0,
  consistency: 0,
  ovr: Math.round(calculateOverallRating(h) * 10) / 10 + ovrOffset,
  form: 0,
  energy: 0,
  price: 0,
});

describe("stable progress overview", () => {
  it("counts horses as improving, stalled or declining over the last seven days", () => {
    const up = horse("up");
    const flat = horse("flat");
    const down = horse("down");
    const fresh = horse("fresh");
    const overview = buildProgressOverview(
      [up, flat, down, fresh],
      {
        // The day-23 snapshot is the week-old baseline; older ones are ignored.
        up: [snap(up, 10, 9), snap(up, 23, -1.5), snap(up, 30, 0)],
        flat: [snap(flat, 23, 0), snap(flat, 30, 0)],
        down: [snap(down, 24, 2), snap(down, 30, 0)],
        fresh: [snap(fresh, 30, 0)],
      },
      30,
    );
    expect(overview.total).toBe(4);
    expect(overview.improving.map((h) => h.horseId)).toEqual(["up"]);
    expect(overview.improving[0]!.change).toBe(1.5);
    expect(overview.stalled.map((h) => h.horseId)).toEqual(["flat"]);
    expect(overview.declining.map((h) => h.horseId)).toEqual(["down"]);
    expect(overview.declining[0]!.change).toBe(-2);
    expect(overview.untracked.map((h) => h.horseId)).toEqual(["fresh"]);
  });

  it("separates each horse's speed, stamina and acceleration trends", () => {
    const original = horse("mixed");
    const mixed = {
      ...original,
      stats: {
        ...original.stats,
        speed: original.stats.speed + 2,
        stamina: original.stats.stamina - 1,
        acceleration: original.stats.acceleration + 0.04,
      },
    };
    const baseline = {
      ...snap(original, 23, 0),
      speed: original.stats.speed,
      stamina: original.stats.stamina,
      acceleration: original.stats.acceleration,
    };
    const overview = buildProgressOverview([mixed], { mixed: [baseline] }, 30);
    const row = overview.horses[0];

    expect(row?.stats.speed).toMatchObject({ change: 2, trend: "improving" });
    expect(row?.stats.stamina).toMatchObject({ change: -1, trend: "declining" });
    expect(row?.stats.acceleration).toMatchObject({ change: 0, trend: "stalled" });
  });

  it("leaves out rival, retired and consigned horses", () => {
    const overview = buildProgressOverview(
      [
        horse("rival", { ownership: makeNpcOwned(asNpcStableId("s1")) } as Partial<Horse>),
        horse("retired", { lifecycleStatus: "retired" } as Partial<Horse>),
        horse("selling", { consignedSaleId: "sale-1" } as Partial<Horse>),
      ],
      {},
      30,
    );
    expect(overview.total).toBe(0);
  });

  it("treats a move under a tenth of a point as stalled", () => {
    expect(progressTrend(0.1)).toBe("improving");
    expect(progressTrend(0.04)).toBe("stalled");
    expect(progressTrend(-0.1)).toBe("declining");
    expect(progressTrend(undefined)).toBe("untracked");
  });
});
