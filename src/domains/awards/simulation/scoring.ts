/**
 * awards/scoring.ts - Regional awards scoring engine
 *
 * This file calculates award points based on race performance for regional
 * awards (North America, Europe, Asia-Pacific, South America).
 *
 * Dependencies: ../types (Horse, Race), ./types (AwardRegion, RegionalAwardCategory, RegionalAward, REGIONAL_SCORING, COUNTRY_TO_REGION, NORTH_AMERICAN_CATEGORIES, EUROPEAN_CATEGORIES, ASIA_PACIFIC_CATEGORIES, SOUTH_AMERICAN_CATEGORIES), @/core/data/gradedRaces (getTrackContinent, Continent)
 * Related files: types.ts (award type definitions), index.ts (re-exports)
 */

// Regional Awards Scoring Engine
// Calculates award points based on race performance

import type { Horse } from "@/domains/horse/simulation/types";
import type { Race } from "@/domains/race/simulation/types";
import type {
  AwardRegion,
  RegionalAwardCategory,
  RegionalAward,
} from "@/domains/awards/model/types";
import {
  REGIONAL_SCORING,
  NORTH_AMERICAN_CATEGORIES,
  EUROPEAN_CATEGORIES,
  ASIA_PACIFIC_CATEGORIES,
  SOUTH_AMERICAN_CATEGORIES,
  CONTINENT_TO_REGION,
} from "@/domains/awards/model/types";
import { getTrackContinent } from "@/shared/data/accessors/gradedRacesAccessor";
import { DAYS_PER_YEAR } from "@/domains/calendar/model/calendarConstants";
import { isMaleHorse, isFemaleHorse } from "@/domains/horse/simulation/gender";
import { isPlayerOwned } from "@/domains/horse/simulation/ownership";

// Get eligible categories for a region
function getCategoriesForRegion(region: AwardRegion): readonly RegionalAwardCategory[] {
  switch (region) {
    case "north_america":
      return NORTH_AMERICAN_CATEGORIES;
    case "europe":
      return EUROPEAN_CATEGORIES;
    case "asia_pacific":
      return ASIA_PACIFIC_CATEGORIES;
    case "south_america":
      return SOUTH_AMERICAN_CATEGORIES;
    default:
      return [];
  }
}

// Calculate points for a single race result
function calculateRacePoints(
  historyEntry: Horse["raceHistory"][0],
  weights: (typeof REGIONAL_SCORING)[AwardRegion],
): number {
  let points = 0;

  // Win points based on grade
  if (historyEntry.position === 1) {
    if (historyEntry.grade === "G1") {
      points += weights.G1_WIN;
    } else if (historyEntry.grade === "G2") {
      points += weights.G2_WIN;
    } else if (historyEntry.grade === "G3") {
      points += weights.G3_WIN;
    } else if (historyEntry.grade) {
      points += weights.STAKES_WIN;
    }
  } else if (historyEntry.position && historyEntry.position <= 3 && historyEntry.grade) {
    // Placed in graded race
    points += weights.GRADED_PLACE;
  }

  // Beyer bonuses
  if (historyEntry.beyer) {
    if (historyEntry.beyer >= 110) {
      points += weights.BEYER_110_PLUS;
    } else if (historyEntry.beyer >= 100) {
      points += weights.BEYER_100_PLUS;
    }
  }

  return points;
}

// Check if horse is eligible for a category
function isEligibleForCategory(
  horse: Horse,
  category: RegionalAwardCategory,
  historyEntry: Horse["raceHistory"][0],
): boolean {
  const age = horse.age;
  const gender = horse.gender;
  const distance = historyEntry.distance || 0;
  const surface = historyEntry.surface?.toLowerCase() || "";

  switch (category) {
    // Horse of the Year - any horse eligible
    case "horse_of_the_year":
      return true;

    // Age-based categories
    case "champion_2yo_male":
    case "champion_2yo_colt":
      return age === 2 && isMaleHorse(gender);
    case "champion_2yo_female":
    case "champion_2yo_filly":
      return age === 2 && isFemaleHorse(gender);
    case "champion_3yo_male":
    case "champion_3yo_colt":
    case "campeon_3yo_macho":
      return age === 3 && isMaleHorse(gender);
    case "champion_3yo_female":
    case "champion_3yo_filly":
    case "campeona_3yo_hembras":
      return age === 3 && isFemaleHorse(gender);
    case "champion_2yo":
      return age === 2;
    case "potrillo_del_ano":
      return age === 2 && isMaleHorse(gender);
    case "potranca_del_ano":
      return age === 2 && isFemaleHorse(gender);
    case "champion_3yo":
      return age === 3;

    // Older horse categories
    case "champion_older_dirt_male":
      return age >= 4 && isMaleHorse(gender) && surface === "dirt";
    case "champion_older_dirt_female":
      return age >= 4 && isFemaleHorse(gender) && surface === "dirt";
    case "champion_older_horse":
    case "campeon_mayor":
      return age >= 4;

    // Sprint categories
    case "champion_sprint_male":
      return distance <= 1400 && isMaleHorse(gender);
    case "champion_sprint_female":
      return distance <= 1400 && isFemaleHorse(gender);
    case "champion_sprinter_eu":
    case "champion_sprinter_apac":
    case "campeon_velocidad":
      return distance <= 1400;

    // Stayer categories
    case "champion_stayer":
    case "campeon_fondo":
      return distance >= 2400;

    // Turf categories
    case "champion_turf_male":
      return isMaleHorse(gender) && surface === "turf";
    case "champion_turf_female":
      return isFemaleHorse(gender) && surface === "turf";

    // Middle distance
    case "champion_middle_distance":
      return distance >= 1400 && distance <= 2000;

    // Filly/Mare categories
    case "champion_filly_or_mare":
      return isFemaleHorse(gender);

    // Steeplechase - entries raced over jumps (hurdle or chase)
    case "champion_steeplechase":
      return historyEntry.raceFormat === "hurdle" || historyEntry.raceFormat === "chase";

    // Award of merit (special handling)
    case "award_of_merit":
      return false; // Handled separately

    // International/Trainer/Jockey (not horse awards)
    case "champion_international":
    case "champion_trainer":
    case "jumps_jockey_of_the_year":
      return false;

    default:
      return false;
  }
}

/**
 * Calculate total points for a horse in a region's awards.
 *
 * Filters race history to relevant year and region, checks category eligibility,
 * and sums points based on race performance (grade wins, places, Beyer bonuses).
 *
 * @param horse - The horse to calculate points for
 * @param year - Award year
 * @param region - Award region
 * @param category - Award category
 * @param raceMap - Pre-computed Map of race ID to Race for O(1) lookups
 * @returns Total points earned in this category
 */
export function calculateAwardPoints(
  horse: Horse,
  year: number,
  region: AwardRegion,
  category: RegionalAwardCategory,
  raceMap: Map<string, Race>,
): number {
  const weights = REGIONAL_SCORING[region];
  let totalPoints = 0;

  // Filter race history to relevant year and region
  const yearStart = (year - 1) * DAYS_PER_YEAR + 1;
  const yearEnd = year * DAYS_PER_YEAR;

  for (const historyEntry of horse.raceHistory) {
    // Check if within award year
    if (historyEntry.day < yearStart || historyEntry.day > yearEnd) {
      continue;
    }

    // Check if race is in this region (by track)
    const race = raceMap.get(historyEntry.raceId);
    if (!race?.graded?.track) continue;

    const trackContinent = getTrackContinent(race.graded.track);
    const trackRegion = CONTINENT_TO_REGION[trackContinent];
    if (trackRegion !== region) continue;

    // Check category eligibility
    if (!isEligibleForCategory(horse, category, historyEntry)) {
      continue;
    }

    totalPoints += calculateRacePoints(historyEntry, weights);
  }

  return totalPoints;
}

/** Per-horse, per-category scoring tallies used for deterministic tie-breaking. */
interface CategoryTally {
  points: number;
  gradedWins: number;
  earnings: number;
}

interface AwardCandidate extends CategoryTally {
  horse: Horse;
}

/**
 * Deterministic tie-break comparator for award candidates.
 *
 * Sort chain: points (desc) → graded wins on point-scoring entries (desc) →
 * earnings on point-scoring entries (desc) → horseId (lexicographic asc).
 * The final horseId comparison makes the outcome independent of input order.
 *
 * @param a - First candidate
 * @param b - Second candidate
 */
function compareAwardCandidates(a: AwardCandidate, b: AwardCandidate): number {
  if (b.points !== a.points) return b.points - a.points;
  if (b.gradedWins !== a.gradedWins) return b.gradedWins - a.gradedWins;
  if (b.earnings !== a.earnings) return b.earnings - a.earnings;
  return a.horse.id < b.horse.id ? -1 : a.horse.id > b.horse.id ? 1 : 0;
}

/**
 * Determine winners for all awards in a region.
 *
 * Calculates points for all eligible horses in each category and selects
 * the highest-scoring horse as the winner. Ties are resolved deterministically
 * via {@link compareAwardCandidates}: points → graded wins → earnings → horseId.
 *
 * @param horses - All horses in the game
 * @param year - Award year
 * @param region - Award region
 * @param raceMap - Pre-computed Map of race ID to Race for O(1) lookups
 * @returns Array of regional award winners without ID and ceremony day
 */
export function determineRegionalWinners(
  horses: Horse[],
  year: number,
  region: AwardRegion,
  raceMap: Map<string, Race>,
): Omit<RegionalAward, "id" | "ceremonyDay">[] {
  const categories = getCategoriesForRegion(region).filter(
    (c) =>
      c !== "award_of_merit" &&
      c !== "champion_international" &&
      c !== "champion_trainer" &&
      c !== "jumps_jockey_of_the_year",
  );
  const weights = REGIONAL_SCORING[region];
  const yearStart = (year - 1) * DAYS_PER_YEAR + 1;
  const yearEnd = year * DAYS_PER_YEAR;

  // Per-horse, per-category scoring tallies and qualifying race IDs
  const tallyMap = new Map<string, Map<RegionalAwardCategory, CategoryTally>>();
  const qualifyingMap = new Map<string, Map<RegionalAwardCategory, string[]>>();

  for (const horse of horses) {
    let horseHasAny = false;
    const catTallies = new Map<RegionalAwardCategory, CategoryTally>();
    const catRaces = new Map<RegionalAwardCategory, string[]>();

    for (const entry of horse.raceHistory) {
      if (entry.day < yearStart || entry.day > yearEnd) continue;
      const race = raceMap.get(entry.raceId);
      if (!race?.graded?.track) continue;
      const trackContinent = getTrackContinent(race.graded.track);
      if (CONTINENT_TO_REGION[trackContinent] !== region) continue;

      for (const category of categories) {
        if (!isEligibleForCategory(horse, category, entry)) continue;
        const pts = calculateRacePoints(entry, weights);
        if (pts > 0) {
          const tally = catTallies.get(category) ?? { points: 0, gradedWins: 0, earnings: 0 };
          tally.points += pts;
          if (
            entry.position === 1 &&
            (entry.grade === "G1" || entry.grade === "G2" || entry.grade === "G3")
          ) {
            tally.gradedWins += 1;
          }
          tally.earnings += entry.purseEarned ?? entry.purse ?? 0;
          catTallies.set(category, tally);
          if (entry.grade) {
            const races = catRaces.get(category) ?? [];
            races.push(entry.raceId);
            catRaces.set(category, races);
          }
          horseHasAny = true;
        }
      }
    }

    if (horseHasAny) {
      tallyMap.set(horse.id, catTallies);
      qualifyingMap.set(horse.id, catRaces);
    }
  }

  // Pick winner per category
  const winners: Omit<RegionalAward, "id" | "ceremonyDay">[] = [];
  for (const category of categories) {
    const candidates: AwardCandidate[] = [];
    for (const horse of horses) {
      const tally = tallyMap.get(horse.id)?.get(category);
      // Unowned world stock cannot win an award: downstream code treats a
      // missing stableId as "the player's award".
      if (tally && tally.points > 0 && (isPlayerOwned(horse) || horse.ownership?.type === "npc"))
        candidates.push({ horse, ...tally });
    }
    candidates.sort(compareAwardCandidates);
    if (candidates.length > 0) {
      const winner = candidates[0];
      const runnerUp = candidates[1];
      winners.push({
        year,
        region,
        category,
        horseId: winner.horse.id,
        horseName: winner.horse.name,
        stableId: isPlayerOwned(winner.horse)
          ? undefined
          : winner.horse.ownership?.type === "npc"
            ? winner.horse.ownership.stableId
            : undefined,
        points: winner.points,
        runnerUpId: runnerUp?.horse.id,
        runnerUpPoints: runnerUp?.points || 0,
        margin: runnerUp ? winner.points - runnerUp.points : winner.points,
        qualifyingRaces: qualifyingMap.get(winner.horse.id)?.get(category) ?? [],
      });
    }
  }

  return winners;
}

/**
 * Determine the Jumps Jockey of the Year for a region.
 *
 * Jockeys score points from their mounts' hurdle/chase starts in the region's
 * graded races (same weights as horse categories). Deterministic order:
 * points desc → graded wins desc → jockeyId asc.
 *
 * @param horses - All horses in the game
 * @param jockeys - All jockeys in the game
 * @param raceMap - Pre-computed Map of race ID to Race for O(1) lookups
 * @param year - Award year
 * @param region - Award region
 * @returns Array with the winner award (empty when no qualifying rides)
 */
export function determineJumpsJockeyWinners(
  horses: Horse[],
  jockeys: { id: string; name?: string; person?: { biography?: { displayName?: string } } }[],
  raceMap: Map<string, Race>,
  year: number,
  region: AwardRegion,
): Omit<RegionalAward, "id" | "ceremonyDay">[] {
  const weights = REGIONAL_SCORING[region];
  const yearStart = (year - 1) * DAYS_PER_YEAR + 1;
  const yearEnd = year * DAYS_PER_YEAR;

  const tallies = new Map<string, CategoryTally>();
  const qualifying = new Map<string, string[]>();

  for (const horse of horses) {
    for (const entry of horse.raceHistory) {
      if (entry.day < yearStart || entry.day > yearEnd) continue;
      if (entry.raceFormat !== "hurdle" && entry.raceFormat !== "chase") continue;
      if (!entry.jockeyId) continue;
      const race = raceMap.get(entry.raceId);
      if (!race?.graded?.track) continue;
      const trackContinent = getTrackContinent(race.graded.track);
      if (CONTINENT_TO_REGION[trackContinent] !== region) continue;

      const pts = calculateRacePoints(entry, weights);
      if (pts <= 0) continue;
      const tally = tallies.get(entry.jockeyId) ?? { points: 0, gradedWins: 0, earnings: 0 };
      tally.points += pts;
      if (
        entry.position === 1 &&
        (entry.grade === "G1" || entry.grade === "G2" || entry.grade === "G3")
      ) {
        tally.gradedWins += 1;
      }
      tally.earnings += entry.purseEarned ?? entry.purse ?? 0;
      tallies.set(entry.jockeyId, tally);
      if (entry.grade) {
        const races = qualifying.get(entry.jockeyId) ?? [];
        races.push(entry.raceId);
        qualifying.set(entry.jockeyId, races);
      }
    }
  }

  const jockeyName = (id: string): string => {
    const j = jockeys.find((jk) => jk.id === id);
    return j?.person?.biography?.displayName ?? j?.name ?? id;
  };

  const sorted = [...tallies.entries()].sort(([idA, a], [idB, b]) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.gradedWins !== a.gradedWins) return b.gradedWins - a.gradedWins;
    return idA < idB ? -1 : idA > idB ? 1 : 0;
  });

  const winner = sorted[0];
  if (!winner || winner[1].points <= 0) return [];
  const runnerUp = sorted[1];

  return [
    {
      year,
      region,
      category: "jumps_jockey_of_the_year",
      horseId: "",
      horseName: jockeyName(winner[0]),
      points: winner[1].points,
      runnerUpId: runnerUp?.[0],
      runnerUpPoints: runnerUp?.[1].points ?? 0,
      margin: runnerUp ? winner[1].points - runnerUp[1].points : winner[1].points,
      qualifyingRaces: qualifying.get(winner[0]) ?? [],
      winnerType: "jockey",
      jockeyId: winner[0],
      jockeyName: jockeyName(winner[0]),
    },
  ];
}

/**
 * Determine winners for all regions.
 *
 * Aggregates regional winners from North America, Europe, Asia-Pacific,
 * and South America into a single array.
 *
 * @param horses - All horses in the game
 * @param races - All races in the game
 * @param year - Award year
 * @returns Array of all regional award winners without ID and ceremony day
 */
export function determineAllRegionalWinners(
  horses: Horse[],
  races: Race[],
  year: number,
): Omit<RegionalAward, "id" | "ceremonyDay">[] {
  const raceMap = new Map(races.map((r) => [r.id, r]));
  const regions: AwardRegion[] = ["north_america", "europe", "asia_pacific", "south_america"];
  let allWinners: Omit<RegionalAward, "id" | "ceremonyDay">[] = [];

  for (const region of regions) {
    const regionalWinners = determineRegionalWinners(horses, year, region, raceMap);
    allWinners = allWinners.concat(regionalWinners);
  }

  return allWinners;
}
