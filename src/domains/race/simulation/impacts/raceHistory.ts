/**
 * raceHistory.ts - Race history and Triple Crown progress impact generators
 *
 * Extracted from raceImpactGenerator.ts.
 */

import type { RaceHistoryImpact, TripleCrownProgressImpact } from "@/platform/resolver/impacts";
import type { Rng } from "@/shared/common/rng";
import { generateUUID } from "@/shared/uuid/uuid";
import { getCurrentYear } from "@/domains/race/simulation/schedule";
import { GRADED_RACES_BY_TRIPLECROWN_KEY } from "@/shared/data/accessors/gradedRacesAccessor";
import { PRIZE_SPLIT, GRADED_PRIZE_SPLIT } from "@/domains/market/model/economicConstants";
import type { Race, Horse } from "@/platform/game/types";
import type { HorseOwnership } from "@/domains/horse/simulation/ownership";

export function generateRaceHistoryImpact(
  horse: Horse,
  position: number,
  time: number,
  race: Race,
  adjustedBeyer: number,
  newDay: number,
  runner?: {
    horseId: string;
    gate?: number;
    lane?: number;
    dnfReason?: import("@/domains/race/model/jumpsConstants").DnfReason;
  },
  rng?: Rng,
  raceEntry?: { jockeyId?: string; ownership?: HorseOwnership },
  getId?: () => string,
): RaceHistoryImpact {
  let winAndYouInQualified = undefined;
  if (position === 1 && race.graded?.winAndYouInTarget) {
    const currentYear = getCurrentYear(newDay);
    winAndYouInQualified = {
      year: currentYear,
      raceId: race.id,
      raceKey: race.graded.winAndYouInTarget,
    };
  }

  const dnfReason = runner?.dnfReason;
  const raceFormat = race.discipline ?? race.raceFormat ?? "flat";
  const prizeSplit = race.graded ? GRADED_PRIZE_SPLIT : PRIZE_SPLIT;
  // DNFs earn nothing even when their position lands inside the split.
  const purseEarned =
    !dnfReason && position - 1 < prizeSplit.length
      ? Math.round(race.purse * prizeSplit[position - 1])
      : 0;

  return {
    id: getId ? getId() : generateUUID(rng),
    intentId: "",
    day: newDay,
    phase: "raceResolution",
    logLevel: "always",
    type: "race_history",
    horseId: horse.id,
    raceHistoryEntry: {
      raceId: race.id,
      raceName: race.name,
      position,
      day: newDay,
      beyer: adjustedBeyer,
      grade: race.graded?.grade,
      distance: race.distance,
      surface: race.graded?.surface,
      purse: race.purse,
      purseEarned,
      fieldSize: 0,
      raceClass: race.raceClass,
      gate: runner?.gate,
      lane: runner?.lane,
      jockeyId: raceEntry?.jockeyId,
      raceFormat,
      dnfReason,
      stableId:
        raceEntry?.ownership?.type === "npc"
          ? raceEntry.ownership.stableId
          : horse.ownership?.type === "npc"
            ? horse.ownership.stableId
            : undefined,
      winAndYouInQualified,
    },
    reason: "Race completed",
  } as RaceHistoryImpact;
}

export function generateTripleCrownProgressImpact(
  horse: Horse,
  position: number,
  race: Race,
  newDay: number,
  rng?: Rng,
  getId?: () => string,
): TripleCrownProgressImpact | null {
  if (position === 1 && race.graded?.triplecrownKey) {
    const currentYear = getCurrentYear(newDay);
    const triplecrownKey = race.graded.triplecrownKey;
    const tcRaces = GRADED_RACES_BY_TRIPLECROWN_KEY.get(triplecrownKey) ?? [];

    const legs = tcRaces.map((tcRace) => {
      if (tcRace.key === race.graded?.key) {
        return { raceKey: tcRace.key, position, day: newDay };
      }
      const historyEntry = horse.raceHistory.find(
        (rh) => rh.raceId === tcRace.key || rh.raceName === tcRace.name,
      );
      return {
        raceKey: tcRace.key,
        position: historyEntry?.position ?? 999,
        day: historyEntry?.day ?? 0,
      };
    });

    const won = legs.every((leg) => leg.position === 1);

    return {
      id: getId ? getId() : generateUUID(rng),
      intentId: "",
      day: newDay,
      phase: "raceResolution",
      logLevel: "always",
      type: "triple_crown_progress",
      horseId: horse.id,
      triplecrownKey,
      year: currentYear,
      legs,
      won,
      reason: won
        ? `Triple Crown winner! ${horse.name} won ${triplecrownKey}`
        : `Triple Crown progress updated for ${horse.name}`,
    } as TripleCrownProgressImpact;
  }
  return null;
}
