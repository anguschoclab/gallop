import { describe, it, expect } from "vitest";
import { HorseHandler } from "@/platform/resolver/handlers/HorseHandler";
import type { GameState } from "@/platform/game/store/state";
import type { InjuryImpact, HealthStatusImpact } from "@/platform/resolver/impacts";
import { h2r } from "@/tests/helpers/sampleGameState";

describe("HorseHandler - Injury Handling", () => {
  it("should update horse health status when injured", () => {
    const handler = new HorseHandler();
    const state = {
      horses: h2r([
        { id: "horse-1", name: "Star", healthStatus: "healthy", ownership: makeUnowned() },
      ] as unknown as Horse[]),
    } as unknown as GameState;

    const impact: InjuryImpact = {
      id: "imp-1",
      intentId: "",
      day: 10,
      phase: "raceResolution",
      logLevel: "always",
      type: "injury",
      horseId: "horse-1",
      severity: "moderate",
      injuryType: "Sore shins",
      recoveryDays: 20,
      reason: "Race injury",
    };

    const draft: any = structuredClone(state);
    handler.handle(draft, impact);

    const horse = draft.horses["horse-1"];
    expect(horse.healthStatus).toBe("recovering");
    expect(horse.activeInjury).toBeDefined();
    expect(horse.activeInjury.type).toBe("Sore shins");
    expect(horse.activeInjury.recoveryDays).toBe(20);
  });

  it("should mark horse as other_illness for career-ending injuries", () => {
    const handler = new HorseHandler();
    const state = {
      horses: h2r([
        { id: "horse-1", name: "Star", healthStatus: "healthy", ownership: makeUnowned() },
      ] as unknown as Horse[]),
    } as unknown as GameState;

    const impact: InjuryImpact = {
      id: "imp-1",
      intentId: "",
      day: 10,
      phase: "raceResolution",
      logLevel: "always",
      type: "injury",
      horseId: "horse-1",
      severity: "career-ending",
      injuryType: "Severe fracture",
      recoveryDays: 999,
      reason: "Race injury",
    };

    const draft: any = structuredClone(state);
    handler.handle(draft, impact);

    const horse = draft.horses["horse-1"];
    expect(horse.healthStatus).toBe("other_illness");
  });

  it("should NOT overwrite covering_sickness with an injury", () => {
    const handler = new HorseHandler();
    const state = {
      horses: h2r([
        { id: "horse-1", name: "Star", healthStatus: "covering_sickness", healthStatusDay: 5 },
      ] as unknown as Horse[]),
    } as unknown as GameState;

    const impact: InjuryImpact = {
      id: "imp-1",
      intentId: "",
      day: 10,
      phase: "raceResolution",
      logLevel: "always",
      type: "injury",
      horseId: "horse-1",
      severity: "moderate",
      injuryType: "Sore shins",
      recoveryDays: 20,
      reason: "Race injury",
    };

    const draft: any = structuredClone(state);
    handler.handle(draft, impact);

    const horse = draft.horses["horse-1"];
    expect(horse.healthStatus).toBe("covering_sickness");
    expect(horse.healthStatusDay).toBe(5);
    expect(horse.activeInjury).toBeUndefined();
  });

  it("should NOT overwrite other_illness with an injury", () => {
    const handler = new HorseHandler();
    const state = {
      horses: h2r([
        { id: "horse-1", name: "Star", healthStatus: "other_illness", healthStatusDay: 3 },
      ] as unknown as Horse[]),
    } as unknown as GameState;

    const impact: InjuryImpact = {
      id: "imp-1",
      intentId: "",
      day: 10,
      phase: "raceResolution",
      logLevel: "always",
      type: "injury",
      horseId: "horse-1",
      severity: "major",
      injuryType: "Tendon tear",
      recoveryDays: 45,
      reason: "Race injury",
    };

    const draft: any = structuredClone(state);
    handler.handle(draft, impact);

    const horse = draft.horses["horse-1"];
    expect(horse.healthStatus).toBe("other_illness");
    expect(horse.healthStatusDay).toBe(3);
    expect(horse.activeInjury).toBeUndefined();
  });

  it("should NOT overwrite recovering status with an injury", () => {
    const handler = new HorseHandler();
    const state = {
      horses: h2r([
        { id: "horse-1", name: "Star", healthStatus: "recovering", healthStatusDay: 8 },
      ] as unknown as Horse[]),
    } as unknown as GameState;

    const impact: InjuryImpact = {
      id: "imp-1",
      intentId: "",
      day: 10,
      phase: "raceResolution",
      logLevel: "always",
      type: "injury",
      horseId: "horse-1",
      severity: "minor",
      injuryType: "Soft tissue strain",
      recoveryDays: 14,
      reason: "Race injury",
    };

    const draft: any = structuredClone(state);
    handler.handle(draft, impact);

    const horse = draft.horses["horse-1"];
    expect(horse.healthStatus).toBe("recovering");
    expect(horse.healthStatusDay).toBe(8);
    expect(horse.activeInjury).toBeUndefined();
  });

  it("should NOT overwrite existing sickness via health_status_change impact", () => {
    const handler = new HorseHandler();
    const state = {
      horses: h2r([
        { id: "horse-1", name: "Star", healthStatus: "covering_sickness", healthStatusDay: 5 },
      ] as unknown as Horse[]),
    } as unknown as GameState;

    const impact: HealthStatusImpact = {
      id: "imp-1",
      intentId: "",
      day: 10,
      phase: "trainingResolution",
      logLevel: "always",
      type: "health_status_change",
      horseId: "horse-1",
      status: "other_illness",
      previousStatus: "healthy",
      reason: "OCD injury during training",
    };

    const draft: any = structuredClone(state);
    handler.handle(draft, impact);

    const horse = draft.horses["horse-1"];
    expect(horse.healthStatus).toBe("covering_sickness");
    expect(horse.healthStatusDay).toBe(5);
  });

  // ── Career-ending body text tests ──────────────────────────────────────────

  it("should use 'Career-ending' in inbox body for career-ending injuries", () => {
    const handler = new HorseHandler();
    const state = {
      horses: h2r([
        { id: "horse-1", name: "Star", healthStatus: "healthy", ownership: makePlayerOwned() },
      ] as unknown as Horse[]),
      inbox: [],
    } as unknown as GameState;

    const impact: InjuryImpact = {
      id: "imp-1",
      intentId: "",
      day: 10,
      phase: "raceResolution",
      logLevel: "always",
      type: "injury",
      horseId: "horse-1",
      severity: "career-ending",
      injuryType: "Fractured sesamoid",
      recoveryDays: 999,
      reason: "Race injury",
    };

    const draft: any = structuredClone(state);
    handler.handle(draft, impact);

    expect(draft.inbox).toHaveLength(1);
    expect(draft.inbox[0].body).toContain("Career-ending");
    expect(draft.inbox[0].body).not.toContain("999");
  });

  it("should include the impact reason in the inbox body", () => {
    const handler = new HorseHandler();
    const state = {
      horses: h2r([
        { id: "horse-1", name: "Star", healthStatus: "healthy", ownership: makePlayerOwned() },
      ] as unknown as Horse[]),
      inbox: [],
    } as unknown as GameState;

    const impact: InjuryImpact = {
      id: "imp-1",
      intentId: "",
      day: 10,
      phase: "raceResolution",
      logLevel: "always",
      type: "injury",
      horseId: "horse-1",
      severity: "major",
      injuryType: "Bowed tendon",
      recoveryDays: 90,
      reason: "Injury sustained during race: Bowed tendon (major) — heavy track, low energy",
    };

    const draft: any = structuredClone(state);
    handler.handle(draft, impact);

    expect(draft.inbox).toHaveLength(1);
    expect(draft.inbox[0].body).toContain(impact.reason);
  });

  it("should include the impact reason in the campaign flag message", () => {
    const handler = new HorseHandler();
    const state = {
      horses: h2r([
        { id: "horse-1", name: "Star", healthStatus: "healthy", ownership: makePlayerOwned() },
      ] as unknown as Horse[]),
      inbox: [],
      campaigns: [
        {
          horseId: "horse-1",
          goalType: "free_run",
          autoManaged: false,
          flags: [],
          slots: [],
          confirmedAptitudes: {
            surfaceStarts: { Turf: 0, Dirt: 0, Synthetic: 0 },
            distanceBandStarts: { sprint: 0, mile: 0, intermediate: 0, staying: 0 },
          },
          createdDay: 1,
          lastReviewedDay: 1,
        },
      ],
    } as unknown as GameState;

    const impact: InjuryImpact = {
      id: "imp-1",
      intentId: "",
      day: 10,
      phase: "raceResolution",
      logLevel: "always",
      type: "injury",
      horseId: "horse-1",
      severity: "moderate",
      injuryType: "Splint bone inflammation",
      recoveryDays: 30,
      reason: "Injury sustained during race: Splint bone inflammation (moderate) — low energy",
    };

    const draft: any = structuredClone(state);
    handler.handle(draft, impact);

    expect(draft.campaigns[0].flags).toHaveLength(1);
    expect(draft.campaigns[0].flags[0].message).toContain(impact.reason);
  });

  // ── Severity-to-priority mapping tests ─────────────────────────────────────

  it("should assign priority 'info' for minor injuries", () => {
    const handler = new HorseHandler();
    const state = {
      horses: h2r([
        { id: "horse-1", name: "Star", healthStatus: "healthy", ownership: makePlayerOwned() },
      ] as unknown as Horse[]),
      inbox: [],
    } as unknown as GameState;

    const impact: InjuryImpact = {
      id: "imp-1",
      intentId: "",
      day: 10,
      phase: "raceResolution",
      logLevel: "always",
      type: "injury",
      horseId: "horse-1",
      severity: "minor",
      injuryType: "Soft tissue strain",
      recoveryDays: 7,
      reason: "Race injury",
    };

    const draft: any = structuredClone(state);
    handler.handle(draft, impact);

    expect(draft.inbox).toHaveLength(1);
    expect(draft.inbox[0].priority).toBe("info");
    expect(draft.inbox[0].cta).toBeUndefined();
  });

  it("should assign priority 'low' for moderate injuries", () => {
    const handler = new HorseHandler();
    const state = {
      horses: h2r([
        { id: "horse-1", name: "Star", healthStatus: "healthy", ownership: makePlayerOwned() },
      ] as unknown as Horse[]),
      inbox: [],
    } as unknown as GameState;

    const impact: InjuryImpact = {
      id: "imp-1",
      intentId: "",
      day: 10,
      phase: "raceResolution",
      logLevel: "always",
      type: "injury",
      horseId: "horse-1",
      severity: "moderate",
      injuryType: "Tendon strain",
      recoveryDays: 21,
      reason: "Race injury",
    };

    const draft: any = structuredClone(state);
    handler.handle(draft, impact);

    expect(draft.inbox).toHaveLength(1);
    expect(draft.inbox[0].priority).toBe("low");
    expect(draft.inbox[0].cta).toBeUndefined();
  });

  it("should assign priority 'urgent' for major injuries with CTA", () => {
    const handler = new HorseHandler();
    const state = {
      horses: h2r([
        { id: "horse-1", name: "Star", healthStatus: "healthy", ownership: makePlayerOwned() },
      ] as unknown as Horse[]),
      inbox: [],
    } as unknown as GameState;

    const impact: InjuryImpact = {
      id: "imp-1",
      intentId: "",
      day: 10,
      phase: "raceResolution",
      logLevel: "always",
      type: "injury",
      horseId: "horse-1",
      severity: "major",
      injuryType: "Tendon tear",
      recoveryDays: 120,
      reason: "Race injury",
    };

    const draft: any = structuredClone(state);
    handler.handle(draft, impact);

    expect(draft.inbox).toHaveLength(1);
    expect(draft.inbox[0].priority).toBe("urgent");
    expect(draft.inbox[0].cta).toBeDefined();
  });

  it("should assign priority 'critical' for career-ending injuries with CTA", () => {
    const handler = new HorseHandler();
    const state = {
      horses: h2r([
        { id: "horse-1", name: "Star", healthStatus: "healthy", ownership: makePlayerOwned() },
      ] as unknown as Horse[]),
      inbox: [],
    } as unknown as GameState;

    const impact: InjuryImpact = {
      id: "imp-1",
      intentId: "",
      day: 10,
      phase: "raceResolution",
      logLevel: "always",
      type: "injury",
      horseId: "horse-1",
      severity: "career-ending",
      injuryType: "Fractured sesamoid",
      recoveryDays: 999,
      reason: "Race injury",
    };

    const draft: any = structuredClone(state);
    handler.handle(draft, impact);

    expect(draft.inbox).toHaveLength(1);
    expect(draft.inbox[0].priority).toBe("critical");
    expect(draft.inbox[0].cta).toBeDefined();
  });
});
import type { Horse } from "@/platform/game/types";
import { makePlayerOwned, makeUnowned } from "@/domains/horse/simulation/ownership";
