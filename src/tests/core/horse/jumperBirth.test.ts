import { describe, it, expect } from "vitest";
import { generateNpcHorse } from "@/domains/horse/simulation/horseFactory";
import { getJumpStat, isJumper } from "@/domains/horse/simulation/stats";
import { resolveDistanceAptitude } from "@/domains/genetics/simulation/phenotype/aptitude";
import { createRng } from "@/shared/common/rng";
import { createTestHorse } from "@/tests/helpers";
import type { Stable } from "@/platform/game/types";

function mkStable(country: string): Stable {
  return {
    id: "stable-1",
    name: "Test Stable",
    tier: "mid",
    personality: "conservative",
    country,
  } as unknown as Stable;
}

describe("jumper birth bias by stable country", () => {
  function jumpingStats(country: string, seeds: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < seeds; i++) {
      const h = generateNpcHorse(mkStable(country), createRng(1000 + i));
      out.push(getJumpStat(h));
    }
    return out;
  }

  it("NH-country stables produce more high-jumping horses than flat countries", () => {
    const gb = jumpingStats("Great Britain", 200);
    const jp = jumpingStats("Japan", 200);
    const gbElite = gb.filter((s) => s >= 80).length;
    const jpElite = jp.filter((s) => s >= 80).length;
    expect(gbElite).toBeGreaterThan(jpElite * 3);
  });

  it("jumping stays within 1-100 for all countries", () => {
    for (const s of jumpingStats("Ireland", 30)) {
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(100);
    }
  });
});

describe("getJumpStat / isJumper", () => {
  it("returns the resolved jumping stat", () => {
    const h = createTestHorse();
    h.stats.jumping = 77;
    expect(getJumpStat(h)).toBe(77);
  });

  it("falls back to a derivation when jumping is absent (legacy horses)", () => {
    const h = createTestHorse();
    // @ts-expect-error simulating a legacy stat block
    delete h.stats.jumping;
    const v = getJumpStat(h);
    expect(v).toBeGreaterThanOrEqual(1);
    expect(v).toBeLessThanOrEqual(100);
  });

  it("isJumper is true only when jumping is the best stat", () => {
    const jumper = createTestHorse();
    jumper.stats = {
      ...jumper.stats,
      speed: 40,
      stamina: 40,
      acceleration: 40,
      consistency: 40,
      jumping: 90,
    };
    expect(isJumper(jumper)).toBe(true);

    const flat = createTestHorse();
    flat.stats = { ...flat.stats, speed: 95, jumping: 60 };
    expect(isJumper(flat)).toBe(false);
  });
});

describe("resolveDistanceAptitude — stayer tail", () => {
  it("extends past the old 3200m cap for high locus sums", () => {
    const top = resolveDistanceAptitude([10, 10]);
    expect(top).toBeGreaterThan(3200);
    expect(top).toBeLessThanOrEqual(7000);
    // Low sums unchanged
    expect(resolveDistanceAptitude([5, 5])).toBe(800 + 10 * 120);
    expect(resolveDistanceAptitude([1, 1])).toBe(800 + 2 * 120);
  });
});
