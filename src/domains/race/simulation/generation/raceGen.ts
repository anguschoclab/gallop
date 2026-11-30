/**
 * raceGeneration/raceGen.ts - Base race generation
 *
 * This file provides the single authoritative class config shared by the generic
 * fallback generator and northAmerica.ts, with functions for creating graded races
 * and generating races.
 *
 * Dependencies: ../types (Race, RaceClass), ../rng (Rng, nondeterministicRng), @/core/data/gradedRaces (GradedRace), ../uuid (generateUUID), @/core/common/random (rand, randomWeather), @/core/trackConditions (randomTrackConditionWithClimateBias), @/core/race/naming/legacyFallback (randomRaceName)
 * Related files: northAmerica.ts (uses class config), raceSchedule.ts (uses race generation)
 */

import type { Race, RaceClass } from "@/domains/race/simulation/types";
import type { Rng } from "@/shared/common/rng";
import { nondeterministicRng } from "@/shared/common/rng";
import type { GradedRace } from "@/shared/data/accessors/gradedRacesAccessor";
import { generateUUID } from "@/shared/uuid/uuid";
import { randomWeather } from "@/domains/race/simulation/environment";
import { rand } from "@/shared/common/random";
import { randomTrackConditionWithClimateBias } from "@/domains/race/simulation/trackConditions";
import { randomRaceName } from "@/domains/race/simulation/naming/legacyFallback";
import {
  ENTRY_MAIDEN,
  PURSE_MAIDEN,
  ENTRY_MAIDEN_SPECIAL_WEIGHT,
  PURSE_MAIDEN_SPECIAL_WEIGHT,
  MINSTAT_MAIDEN_SPECIAL_WEIGHT,
  ENTRY_MAIDEN_CLAIMING,
  PURSE_MAIDEN_CLAIMING,
  ENTRY_MAIDEN_OPTIONAL_CLAIMING,
  PURSE_MAIDEN_OPTIONAL_CLAIMING,
  MINSTAT_MAIDEN_OPTIONAL_CLAIMING,
  ENTRY_MAIDEN_STAKES,
  PURSE_MAIDEN_STAKES,
  MINSTAT_MAIDEN_STAKES,
  ENTRY_ALLOWANCE,
  PURSE_ALLOWANCE,
  MINSTAT_ALLOWANCE,
  ENTRY_OPTIONAL_CLAIMING,
  PURSE_OPTIONAL_CLAIMING,
  MINSTAT_OPTIONAL_CLAIMING,
  ENTRY_STARTER_ALLOWANCE,
  PURSE_STARTER_ALLOWANCE,
  MINSTAT_STARTER_ALLOWANCE,
  ENTRY_STARTER_HANDICAP,
  PURSE_STARTER_HANDICAP,
  MINSTAT_STARTER_HANDICAP,
  ENTRY_STAKES,
  PURSE_STAKES,
  MINSTAT_STAKES,
  ENTRY_CLAIMING,
  PURSE_CLAIMING,
  MINSTAT_CLAIMING,
  ENTRY_HANDICAP,
  PURSE_HANDICAP,
  MINSTAT_HANDICAP,
  ENTRY_LISTED,
  PURSE_LISTED,
  MINSTAT_LISTED,
  ENTRY_GROUP,
  PURSE_GROUP,
  MINSTAT_GROUP,
  GRADE_G1_MIN_STAT,
  GRADE_G2_MIN_STAT,
  GRADE_G3_MIN_STAT,
  RACE_CLASS_MAIDEN_PROB,
  RACE_CLASS_ALLOWANCE_PROB,
  RACE_CLASS_HANDICAP_PROB,
  RACE_CLASS_STARTER_ALLOWANCE_PROB,
  RACE_CLASS_STARTER_HANDICAP_PROB,
  RACE_CLASS_MAIDEN_STAKES_PROB,
  RACE_CLASS_MAIDEN_CLAIMING_PROB,
  RACE_CLASS_CLAIMING_PROB,
  RACE_CLASS_STAKES_PROB,
  RACE_CLASS_OPTIONAL_CLAIMING_PROB,
  RACE_CLASS_MAIDEN_SPECIAL_WEIGHT_PROB,
  RACE_CLASS_MAIDEN_OPTIONAL_CLAIMING_PROB,
  RACE_CLASS_LISTED_PROB,
  GRADED_ENTRY_FEE_G1,
  GRADED_ENTRY_FEE_G2,
  GRADED_ENTRY_FEE_G3,
  DEFAULT_GRADED_FIELD_SIZE,
  RACE_FIELD_SIZE_MIN,
  RACE_FIELD_SIZE_MAX,
} from "@/domains/race/model/raceClassificationConstants";

/**
 * Single authoritative class config shared by the generic fallback generator
 * and northAmerica.ts. Replaces the identical classConfig in horseGen.ts and
 * NA_CLASS_CONFIG in northAmerica.ts.
 */
export const CLASS_CONFIG: Record<
  RaceClass,
  { entry: number; purse: number; minStat?: number; dist: [number, number] }
> = {
  Maiden: { entry: ENTRY_MAIDEN, purse: PURSE_MAIDEN, dist: [1000, 1400] },
  MaidenSpecialWeight: {
    entry: ENTRY_MAIDEN_SPECIAL_WEIGHT,
    purse: PURSE_MAIDEN_SPECIAL_WEIGHT,
    minStat: MINSTAT_MAIDEN_SPECIAL_WEIGHT,
    dist: [1000, 1600],
  },
  MaidenClaiming: {
    entry: ENTRY_MAIDEN_CLAIMING,
    purse: PURSE_MAIDEN_CLAIMING,
    dist: [1000, 1400],
  },
  MaidenOptionalClaiming: {
    entry: ENTRY_MAIDEN_OPTIONAL_CLAIMING,
    purse: PURSE_MAIDEN_OPTIONAL_CLAIMING,
    minStat: MINSTAT_MAIDEN_OPTIONAL_CLAIMING,
    dist: [1000, 1400],
  },
  MaidenStakes: {
    entry: ENTRY_MAIDEN_STAKES,
    purse: PURSE_MAIDEN_STAKES,
    minStat: MINSTAT_MAIDEN_STAKES,
    dist: [1200, 1800],
  },
  Allowance: {
    entry: ENTRY_ALLOWANCE,
    purse: PURSE_ALLOWANCE,
    minStat: MINSTAT_ALLOWANCE,
    dist: [1200, 1800],
  },
  OptionalClaiming: {
    entry: ENTRY_OPTIONAL_CLAIMING,
    purse: PURSE_OPTIONAL_CLAIMING,
    minStat: MINSTAT_OPTIONAL_CLAIMING,
    dist: [1200, 1800],
  },
  StarterAllowance: {
    entry: ENTRY_STARTER_ALLOWANCE,
    purse: PURSE_STARTER_ALLOWANCE,
    minStat: MINSTAT_STARTER_ALLOWANCE,
    dist: [1200, 1800],
  },
  StarterHandicap: {
    entry: ENTRY_STARTER_HANDICAP,
    purse: PURSE_STARTER_HANDICAP,
    minStat: MINSTAT_STARTER_HANDICAP,
    dist: [1200, 2000],
  },
  Stakes: { entry: ENTRY_STAKES, purse: PURSE_STAKES, minStat: MINSTAT_STAKES, dist: [1400, 2200] },
  Claiming: {
    entry: ENTRY_CLAIMING,
    purse: PURSE_CLAIMING,
    minStat: MINSTAT_CLAIMING,
    dist: [1000, 1800],
  },
  Handicap: {
    entry: ENTRY_HANDICAP,
    purse: PURSE_HANDICAP,
    minStat: MINSTAT_HANDICAP,
    dist: [1200, 2400],
  },
  Listed: { entry: ENTRY_LISTED, purse: PURSE_LISTED, minStat: MINSTAT_LISTED, dist: [1400, 2400] },
  Group: { entry: ENTRY_GROUP, purse: PURSE_GROUP, minStat: MINSTAT_GROUP, dist: [1600, 2400] },
  Graded: { entry: 0, purse: 0, dist: [1200, 2400] },
};

/**
 * Create a graded race from a GradedRace definition.
 *
 * Sets entry fees and minimum stats based on grade, generates random weather
 * and track conditions with temperate/turf bias.
 *
 * @param g - Graded race definition
 * @param gameDay - Day the race takes place
 * @param rng - Random number generator (defaults to nondeterministic)
 * @returns Complete race object
 */
export function makeGradedRace(
  g: GradedRace,
  gameDay: number,
  rng: Rng = nondeterministicRng(),
): Race {
  const entryFee =
    g.grade === "G1"
      ? GRADED_ENTRY_FEE_G1
      : g.grade === "G2"
        ? GRADED_ENTRY_FEE_G2
        : GRADED_ENTRY_FEE_G3;
  const minStat =
    g.grade === "G1" ? GRADE_G1_MIN_STAT : g.grade === "G2" ? GRADE_G2_MIN_STAT : GRADE_G3_MIN_STAT;
  return {
    id: generateUUID(rng),
    name: g.name,
    day: gameDay,
    distance: g.distance,
    raceClass: "Graded",
    entryFee,
    purse: g.purse,
    minStat,
    fieldSize: g.fieldSize ?? DEFAULT_GRADED_FIELD_SIZE,
    entries: [],
    resolved: false,
    graded: {
      key: g.key,
      grade: g.grade,
      track: g.track,
      trackId: g.trackId,
      surface: g.surface,
      country: g.country,
      winAndYouInTarget: g.winAndYouInTarget,
      requiresInvitation: g.requiresInvitation ?? (g.bcKey === "breeders-cup" ? true : undefined),
    },
    trackId: g.trackId,
    discipline: g.discipline,
    raceFormat: g.discipline,
    fenceCount: g.fenceCount,
    invitedHorseIds: [],
    restrictions: g.restrictions,
    weather: randomWeather(rng),
    trackCondition: randomTrackConditionWithClimateBias(rng, "temperate", "turf"),
  };
}

/**
 * Generate a random race with weighted class distribution.
 *
 * Uses weighted random selection for race class, then generates distance,
 * field size, weather, and track conditions.
 *
 * @param day - Day the race takes place
 * @param rng - Random number generator (defaults to nondeterministic)
 * @returns Complete race object
 */
export function generateRace(day: number, rng: Rng = nondeterministicRng()): Race {
  const r = rng.next();
  let cls: RaceClass;
  if (r < RACE_CLASS_MAIDEN_PROB) cls = "Maiden";
  else if (r < RACE_CLASS_MAIDEN_CLAIMING_PROB) cls = "MaidenClaiming";
  else if (r < RACE_CLASS_ALLOWANCE_PROB) cls = "Allowance";
  else if (r < RACE_CLASS_CLAIMING_PROB) cls = "Claiming";
  else if (r < RACE_CLASS_STAKES_PROB) cls = "Stakes";
  else if (r < RACE_CLASS_HANDICAP_PROB) cls = "Handicap";
  else if (r < RACE_CLASS_OPTIONAL_CLAIMING_PROB) cls = "OptionalClaiming";
  else if (r < RACE_CLASS_STARTER_ALLOWANCE_PROB) cls = "StarterAllowance";
  else if (r < RACE_CLASS_MAIDEN_SPECIAL_WEIGHT_PROB) cls = "MaidenSpecialWeight";
  else if (r < RACE_CLASS_STARTER_HANDICAP_PROB) cls = "StarterHandicap";
  else if (r < RACE_CLASS_MAIDEN_OPTIONAL_CLAIMING_PROB) cls = "MaidenOptionalClaiming";
  else if (r < RACE_CLASS_MAIDEN_STAKES_PROB) cls = "MaidenStakes";
  else if (r < RACE_CLASS_LISTED_PROB) cls = "Listed";
  else cls = "Group";

  const cfg = CLASS_CONFIG[cls];
  const distance = rand(cfg.dist[0] / 100, cfg.dist[1] / 100, rng) * 100;
  return {
    id: generateUUID(rng),
    name: randomRaceName(rng),
    day,
    distance,
    raceClass: cls,
    entryFee: cfg.entry,
    purse: cfg.purse,
    minStat: cfg.minStat,
    fieldSize: rand(RACE_FIELD_SIZE_MIN, RACE_FIELD_SIZE_MAX, rng),
    entries: [],
    resolved: false,
    weather: randomWeather(rng),
    trackCondition: randomTrackConditionWithClimateBias(rng, "temperate", "turf"),
  };
}
