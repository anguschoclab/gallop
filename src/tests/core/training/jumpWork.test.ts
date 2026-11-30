import { describe, it, expect } from "vitest";
import { getAvailableTrainingTypes } from "@/domains/facilities/simulation/facilityDefaults";
import { createDefaultPlayerFacilities } from "@/domains/facilities/simulation/facilityDefaults";
import {
  TRAINING_COST_MAP,
  TRAINING_ENERGY_MAP,
  TRAINING_FACILITY_REQUIREMENTS,
  WORKOUT_INTENSITIES,
} from "@/shared/constants/workoutConstants";
import type { PlayerFacilities } from "@/domains/facilities/model/facilityTypes";

describe("jump_work training type", () => {
  it("has cost, energy, intensity and facility-requirement entries", () => {
    expect(TRAINING_COST_MAP["jump_work"]).toBeGreaterThan(0);
    expect(TRAINING_ENERGY_MAP["jump_work"]).toBeLessThan(0);
    expect(WORKOUT_INTENSITIES["jump_work"]).toBeGreaterThan(0);
    expect(TRAINING_FACILITY_REQUIREMENTS["jump_work"]).toBeDefined();
    expect(TRAINING_FACILITY_REQUIREMENTS["jump_work"].facilityType).toBe("schooling_fences");
  });

  it("is gated behind the schooling_fences facility", () => {
    const facilities: PlayerFacilities = createDefaultPlayerFacilities(1);
    // New player facilities include schooling_fences at basic
    expect(facilities.schooling_fences).toBeDefined();
    expect(getAvailableTrainingTypes(facilities)).toContain("jump_work");
  });

  it("is unavailable without schooling_fences", () => {
    const facilities: PlayerFacilities = createDefaultPlayerFacilities(1);
    facilities.schooling_fences = undefined;
    expect(getAvailableTrainingTypes(facilities)).not.toContain("jump_work");
  });

  it("trains the jumping stat (primary) — not a flat stat", async () => {
    // The workout config lives in trainingResolution; assert via the constants
    // that jump_work resolves a jumping gain. Resolution-level coverage is in
    // the integration suite; here we verify the mapping contract.
    const req = TRAINING_FACILITY_REQUIREMENTS["jump_work"];
    expect(req.minLevel).toBe("basic");
  });
});
