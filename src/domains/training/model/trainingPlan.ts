/**
 * trainingPlan.ts - The stable's standing workout plan: how often each horse
 * works and how hard, with optional per-horse overrides.
 */

export type WorkoutFrequency = "off" | "every_third_day" | "every_other_day" | "daily";
export type WorkoutIntensity = "light" | "standard" | "hard";

export interface HorseTrainingPlan {
  frequency: WorkoutFrequency;
  intensity: WorkoutIntensity;
}

export interface TrainingPlanSettings {
  /** When on, the plan works every horse the player owns, not only auto-entered ones. */
  enabled: boolean;
  /** Plan for every horse without its own. */
  stable: HorseTrainingPlan;
  /** Per-horse plans, by horse id. */
  horses: Record<string, HorseTrainingPlan>;
}

/** What automatic workouts did before plans existed: every day, standard. */
export const DEFAULT_HORSE_PLAN: HorseTrainingPlan = { frequency: "daily", intensity: "standard" };

export const DEFAULT_TRAINING_PLAN: TrainingPlanSettings = {
  enabled: false,
  stable: DEFAULT_HORSE_PLAN,
  horses: {},
};

/** Days from one workout to the next; null means the horse is not worked. */
export const FREQUENCY_GAP_DAYS: Record<WorkoutFrequency, number | null> = {
  off: null,
  every_third_day: 3,
  every_other_day: 2,
  daily: 1,
};

export const FREQUENCY_LABELS: Record<WorkoutFrequency, string> = {
  off: "No workouts",
  every_third_day: "Every third day",
  every_other_day: "Every other day",
  daily: "Every day",
};

export interface IntensityProfile {
  label: string;
  /** A horse only works when its energy is at least this. */
  minEnergy: number;
  /**
   * Workouts tried first for each weak stat, in order, when the stable's
   * facilities allow them. The basic workout for the stat is the fallback.
   */
  preferred: Record<"speed" | "stamina" | "acceleration", readonly string[]>;
  description: string;
}

export const INTENSITY_PROFILES: Record<WorkoutIntensity, IntensityProfile> = {
  light: {
    label: "Light",
    minEnergy: 85,
    preferred: { speed: [], stamina: ["swimming", "treadmill", "gallop"], acceleration: [] },
    description:
      "Works only when energy is 85 or higher, and uses swimming, treadmill or gallop for stamina when your facilities allow.",
  },
  standard: {
    label: "Standard",
    minEnergy: 70,
    preferred: { speed: [], stamina: [], acceleration: [] },
    description:
      "Works when energy is 70 or higher with the basic speed, stamina and acceleration workouts.",
  },
  hard: {
    label: "Hard",
    minEnergy: 60,
    preferred: { speed: ["bullet", "breeze"], stamina: [], acceleration: ["gate_work"] },
    description:
      "Works when energy is 60 or higher, and uses bullet, breeze and gate work when your facilities allow. These cost more, use more energy and gain more.",
  },
};

export function resolveHorsePlan(
  settings: TrainingPlanSettings | undefined,
  horseId: string,
): HorseTrainingPlan {
  if (!settings) return DEFAULT_HORSE_PLAN;
  return settings.horses[horseId] ?? settings.stable;
}

/**
 * Expected workouts in a week at this frequency.
 * @param frequency
 */
export function workoutsPerWeek(frequency: WorkoutFrequency): number {
  const gap = FREQUENCY_GAP_DAYS[frequency];
  return gap === null ? 0 : 7 / gap;
}
