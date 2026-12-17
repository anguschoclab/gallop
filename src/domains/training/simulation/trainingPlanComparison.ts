import {
  FREQUENCY_LABELS,
  INTENSITY_PROFILES,
  type WorkoutFrequency,
  type WorkoutIntensity,
} from "@/domains/training/model/trainingPlan";
import {
  projectStableTraining,
  type TrainingProjectionInput,
} from "@/domains/training/simulation/trainingProjection";

export interface TrainingPlanComparisonRow {
  frequency: WorkoutFrequency;
  intensity: WorkoutIntensity;
  label: string;
  workouts: number;
  spend: number;
  gain: number;
  costPerPoint?: number;
}

export type TrainingPlanComparisonInput = Omit<
  TrainingProjectionInput,
  "planFor" | "days" | "captureDays"
> & { days?: number };

/**
 * Seven-day, stable-wide estimates for every useful frequency/intensity pair.
 * @param input - Current horses, races, cash, facilities and budget
 */
export function compareTrainingPlans(
  input: TrainingPlanComparisonInput,
): TrainingPlanComparisonRow[] {
  const frequencies: WorkoutFrequency[] = ["every_third_day", "every_other_day", "daily"];
  const intensities: WorkoutIntensity[] = ["light", "standard", "hard"];
  return frequencies.flatMap((frequency) =>
    intensities.map((intensity): TrainingPlanComparisonRow => {
      const projection = projectStableTraining({
        ...input,
        days: input.days ?? 7,
        planFor: () => ({ frequency, intensity }),
      });
      const gain =
        projection.gains.speed + projection.gains.stamina + projection.gains.acceleration;
      return {
        frequency,
        intensity,
        label: `${FREQUENCY_LABELS[frequency]} · ${INTENSITY_PROFILES[intensity].label}`,
        workouts: projection.workouts,
        spend: projection.spend,
        gain,
        ...(projection.costPerPoint !== undefined ? { costPerPoint: projection.costPerPoint } : {}),
      };
    }),
  );
}

export function bestValuePlan(
  rows: readonly TrainingPlanComparisonRow[],
): TrainingPlanComparisonRow | undefined {
  return rows
    .filter((row) => row.costPerPoint !== undefined)
    .sort((a, b) => (a.costPerPoint ?? Infinity) - (b.costPerPoint ?? Infinity))[0];
}

export function mostGainsPlan(
  rows: readonly TrainingPlanComparisonRow[],
): TrainingPlanComparisonRow | undefined {
  return rows.filter((row) => row.gain > 0).sort((a, b) => b.gain - a.gain)[0];
}
