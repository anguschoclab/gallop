/**
 * useHorseWorkouts.ts - One horse's training record and next-race outlook.
 */

import { useMemo } from "react";
import { useGameWithShallow } from "@/platform/game/store";
import type { Horse } from "@/platform/game/types";
import {
  buildWorkoutLedger,
  type WorkoutLedger,
} from "@/domains/training/simulation/workoutLedger";
import {
  projectNextRace,
  type NextAutoRaceChance,
} from "@/domains/race/simulation/autoTrainingInsights";

export interface HorseWorkouts {
  ledger: WorkoutLedger;
  nextRace?: NextAutoRaceChance;
}

export function useHorseWorkouts(horse: Horse): HorseWorkouts {
  const { horses, races, transactions, progress, day } = useGameWithShallow((s) => ({
    horses: s.horses,
    races: s.races,
    transactions: s.transactions,
    progress: s.horseDailyProgress,
    day: s.day,
  }));

  return useMemo(() => {
    const ledger = buildWorkoutLedger({
      transactions: transactions ?? [],
      horses,
      fromDay: 1,
      toDay: day,
      horseId: horse.id,
    });
    const nextRace = projectNextRace({
      horse,
      horses: Object.values(horses) as Horse[],
      races: Object.values(races ?? {}),
      progress: progress ?? {},
      day,
    });
    return { ledger, ...(nextRace ? { nextRace } : {}) };
  }, [horse, horses, races, transactions, progress, day]);
}
