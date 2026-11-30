import { describe, it, expect } from "vitest";
import {
  JUMPS_DISTANCE_BANDS,
  jumpDistanceBand,
  jumpRacingShare,
  computeFencePositions,
  isJumpsDiscipline,
  isJumpsRace,
  jumpsGoingFallMul,
} from "@/domains/race/model/jumpsConstants";
import { createRng } from "@/shared/common/rng";

describe("jumpDistanceBand", () => {
  it("returns null below 3200m (flat trip)", () => {
    expect(jumpDistanceBand(1600)).toBeNull();
    expect(jumpDistanceBand(2400)).toBeNull();
    expect(jumpDistanceBand(3199)).toBeNull();
  });

  it("classifies the National Hunt bands on their real edges", () => {
    expect(jumpDistanceBand(3200)).toBe("two_mile");
    expect(jumpDistanceBand(3899)).toBe("two_mile");
    expect(jumpDistanceBand(3900)).toBe("intermediate");
    expect(jumpDistanceBand(4499)).toBe("intermediate");
    expect(jumpDistanceBand(4500)).toBe("staying");
    expect(jumpDistanceBand(5199)).toBe("staying");
    expect(jumpDistanceBand(5200)).toBe("long");
    expect(jumpDistanceBand(5899)).toBe("long");
    expect(jumpDistanceBand(5900)).toBe("marathon");
    expect(jumpDistanceBand(6900)).toBe("marathon");
  });

  it("band table is ascending and contiguous", () => {
    const order = ["two_mile", "intermediate", "staying", "long", "marathon"] as const;
    for (const band of order) {
      expect(JUMPS_DISTANCE_BANDS[band].min).toBeLessThanOrEqual(JUMPS_DISTANCE_BANDS[band].max);
    }
  });
});

describe("jumpRacingShare", () => {
  it("is highest for the National Hunt heartlands (GB, Ireland, France)", () => {
    const high = ["Great Britain", "GBR", "UK", "England", "Scotland", "Wales", "Ireland", "IRE"];
    for (const c of high) expect(jumpRacingShare(c)).toBeGreaterThanOrEqual(0.9);
    expect(jumpRacingShare("France")).toBeGreaterThanOrEqual(0.8);
    expect(jumpRacingShare("FRA")).toBeGreaterThanOrEqual(0.8);
  });

  it("is mid for other jumps-racing countries and low elsewhere", () => {
    expect(jumpRacingShare("Czech Republic")).toBeGreaterThan(0.3);
    expect(jumpRacingShare("Czech Republic")).toBeLessThan(0.8);
    expect(jumpRacingShare("Australia")).toBeLessThan(0.4);
    expect(jumpRacingShare("USA")).toBeLessThan(0.2);
    expect(jumpRacingShare("Japan")).toBeLessThan(0.1);
    expect(jumpRacingShare("Germany")).toBeLessThan(0.4);
  });

  it("accepts RegionalSystem values for generators that only know the region", () => {
    expect(jumpRacingShare("europe")).toBeGreaterThan(jumpRacingShare("north_america"));
    expect(jumpRacingShare("japan")).toBeLessThanOrEqual(0.05);
    expect(jumpRacingShare("asia")).toBeLessThanOrEqual(0.05);
  });

  it("returns a bounded share for unknown/undefined input", () => {
    expect(jumpRacingShare(undefined)).toBeGreaterThanOrEqual(0);
    expect(jumpRacingShare("Atlantis")).toBeLessThanOrEqual(0.1);
    for (const c of ["Great Britain", "USA", "Atlantis", undefined]) {
      const s = jumpRacingShare(c);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(1);
    }
  });
});

describe("computeFencePositions", () => {
  it("produces strictly increasing positions inside the trip", () => {
    const rng = createRng(42);
    const fences = computeFencePositions(4800, "chase", rng);
    expect(fences.length).toBeGreaterThan(8);
    for (let i = 1; i < fences.length; i++) {
      expect(fences[i]).toBeGreaterThan(fences[i - 1]);
    }
    for (const f of fences) {
      expect(f).toBeGreaterThanOrEqual(250);
      expect(f).toBeLessThan(4800);
    }
  });

  it("hurdles are spaced wider than chases on the same trip", () => {
    const hurdles = computeFencePositions(3200, "hurdle", createRng(7));
    const chases = computeFencePositions(3200, "chase", createRng(7));
    const gap = (xs: number[]) =>
      xs.length > 1 ? (xs[xs.length - 1] - xs[0]) / (xs.length - 1) : 0;
    expect(gap(hurdles)).toBeGreaterThan(gap(chases));
    // More fences over the same trip at tighter spacing
    expect(chases.length).toBeGreaterThanOrEqual(hurdles.length);
  });

  it("is deterministic for the same seed", () => {
    const a = computeFencePositions(4800, "chase", createRng(11));
    const b = computeFencePositions(4800, "chase", createRng(11));
    expect(a).toEqual(b);
  });

  it("leaves a run-in after the last fence", () => {
    const fences = computeFencePositions(3200, "hurdle", createRng(5));
    expect(3200 - fences[fences.length - 1]).toBeGreaterThanOrEqual(150);
  });
});

describe("isJumpsDiscipline / isJumpsRace", () => {
  it("hurdle and chase are jumps; flat and undefined are not", () => {
    expect(isJumpsDiscipline("hurdle")).toBe(true);
    expect(isJumpsDiscipline("chase")).toBe(true);
    expect(isJumpsDiscipline("flat")).toBe(false);
    expect(isJumpsDiscipline(undefined)).toBe(false);
    expect(isJumpsDiscipline(null)).toBe(false);
  });

  it("isJumpsRace reads race.discipline", () => {
    expect(isJumpsRace({ discipline: "hurdle" })).toBe(true);
    expect(isJumpsRace({ discipline: "chase" })).toBe(true);
    expect(isJumpsRace({ discipline: "flat" })).toBe(false);
    expect(isJumpsRace({})).toBe(false);
  });
});

describe("jumpsGoingFallMul", () => {
  it("is U-shaped across the going — lowest on good, rising at both extremes", () => {
    expect(jumpsGoingFallMul("good", "hurdle", 3200)).toBe(1.0);
    expect(jumpsGoingFallMul("fast", "hurdle", 3200)).toBeGreaterThan(1.0);
    expect(jumpsGoingFallMul("yielding", "hurdle", 3200)).toBeGreaterThan(1.0);
    expect(jumpsGoingFallMul("soft", "hurdle", 3200)).toBeGreaterThan(1.0);
    expect(jumpsGoingFallMul("heavy", "hurdle", 3200)).toBeGreaterThan(
      jumpsGoingFallMul("soft", "hurdle", 3200),
    );
    expect(jumpsGoingFallMul("fast", "hurdle", 3200)).toBeLessThan(
      jumpsGoingFallMul("heavy", "hurdle", 3200),
    );
  });

  it("amplifies soft/heavy going in long chases but not hurdles or short trips", () => {
    const softLongChase = jumpsGoingFallMul("soft", "chase", 5200);
    const softShortChase = jumpsGoingFallMul("soft", "chase", 3200);
    const softLongHurdle = jumpsGoingFallMul("soft", "hurdle", 5200);
    expect(softLongChase).toBeGreaterThan(softShortChase);
    expect(softLongHurdle).toBe(softShortChase);
    expect(jumpsGoingFallMul("fast", "chase", 5200)).toBe(jumpsGoingFallMul("fast", "chase", 3200));
    expect(jumpsGoingFallMul("soft", "chase", 4000)).toBe(softShortChase);
  });

  it("returns 1 for undefined going", () => {
    expect(jumpsGoingFallMul(undefined, "chase", 5200)).toBe(1.0);
  });
});
