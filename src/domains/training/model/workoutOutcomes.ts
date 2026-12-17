import type { Horse } from "@/platform/game/types";

/** The stats the standing Training Plan can target. */
export const PLANNED_STATS = ["speed", "stamina", "acceleration"] as const;
export type PlannedStat = (typeof PLANNED_STATS)[number];

export interface WorkoutOutcomeProfile {
  primary: PlannedStat | "jumping";
  secondary?: PlannedStat | "stamina";
  gainBonus: number;
}

/**
 * The same workout multipliers used by training resolution, exposed for
 * read-only forecasts. Forecasts remain estimates because real gains are seeded.
 */
export const WORKOUT_OUTCOMES: Record<string, WorkoutOutcomeProfile> = {
  speed: { primary: "speed", gainBonus: 1 },
  stamina: { primary: "stamina", gainBonus: 1 },
  acceleration: { primary: "acceleration", gainBonus: 1 },
  bullet: { primary: "speed", secondary: "acceleration", gainBonus: 1.3 },
  breeze: { primary: "speed", secondary: "stamina", gainBonus: 1.1 },
  gate_work: { primary: "acceleration", secondary: "speed", gainBonus: 1.2 },
  swimming: { primary: "stamina", gainBonus: 0.9 },
  gallop: { primary: "stamina", secondary: "speed", gainBonus: 1 },
  treadmill: { primary: "stamina", secondary: "acceleration", gainBonus: 0.95 },
  jump_work: { primary: "jumping", secondary: "stamina", gainBonus: 1.2 },
};

export type TrainableHorseStats = Pick<Horse["stats"], PlannedStat>;
