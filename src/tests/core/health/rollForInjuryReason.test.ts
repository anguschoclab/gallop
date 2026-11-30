/**
 * rollForInjuryReason.test.ts — injury reasons name the contributing factors
 * (low energy, adverse track/weather) so the injury email can tell the player
 * why it happened, not just what happened.
 */
import { describe, it, expect } from "vitest";
import { rollForInjury } from "@/domains/health/simulation/healthSystem";
import { createTestColt } from "@/tests/helpers/createTestHorse";
import type { StaffMember } from "@/domains/staff/model/staffTypes";

// First next() call is the injury roll — 0 always triggers; the rest are
// severity/recovery rolls returning a neutral mid value.
const makeForcedRng = () => {
  let calls = 0;
  return {
    next: () => (calls++ === 0 ? 0 : 0.5),
    int: (min: number, max: number) => Math.floor((min + max) / 2),
    range: (min: number, max: number) => (min + max) / 2,
    pick: <T>(arr: readonly T[]) => arr[0],
    gauss: (mean?: number) => mean ?? 0,
  } as any;
};

const noStaff: StaffMember[] = [];

describe("rollForInjury — reason names contributing factors", () => {
  it("mentions low energy when the horse ran tired", () => {
    const horse = createTestColt({ id: "h1", energy: 20 });
    const impact = rollForInjury(makeForcedRng(), horse, 100, noStaff, undefined);
    expect(impact).not.toBeNull();
    expect(impact!.reason).toContain("low energy");
  });

  it("mentions the track condition when footing was bad", () => {
    const horse = createTestColt({ id: "h1", energy: 90 });
    const impact = rollForInjury(makeForcedRng(), horse, 100, noStaff, {
      trackCondition: "heavy",
    });
    expect(impact).not.toBeNull();
    expect(impact!.reason).toContain("heavy");
  });

  it("mentions adverse weather patterns", () => {
    const horse = createTestColt({ id: "h1", energy: 90 });
    const impact = rollForInjury(makeForcedRng(), horse, 100, noStaff, {
      pattern: "storm",
    });
    expect(impact).not.toBeNull();
    expect(impact!.reason).toContain("storm");
  });

  it("still names the injury type and severity", () => {
    const horse = createTestColt({ id: "h1", energy: 90 });
    const impact = rollForInjury(makeForcedRng(), horse, 100, noStaff, undefined);
    expect(impact).not.toBeNull();
    expect(impact!.reason).toContain("Injury sustained during race");
    expect(impact!.reason).toContain(impact!.injuryType);
  });
});
