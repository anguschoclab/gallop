import {
  goalProgress,
  goalRaceBonus,
  raceGoalClass,
  type GoalClass,
  type StableGoals,
} from "@/domains/stable/simulation/stableGoals";
/**
 * autoRegister.ts - Smart auto-registration for player horses
 *
 * This file provides functionality for automatically entering player-owned horses
 * into the best available upcoming races based on AI suitability scoring,
 * with automatic jockey assignment and budget safety limits.
 *
 * Dependencies: ./types (Horse, Race, Jockey, Stable), @/core/race/eligibility (isHorseEligibleForRace),
 * @/core/race/entryScoring (calculateRaceSuitability), @/game/constants (MAX_HORSES_PER_STABLE_PER_RACE),
 * @/core/stable/stableConfig (PERSONALITY_CONFIG)
 * Related files: npcRaceEntry.ts (jockey selection pattern), autoEntryRunner.ts (campaign auto-entry)
 */

// Auto Register - Smart bulk race entry for player stable
// Uses AI suitability scoring like NPC stables, with budget safety

import type { Horse, Race, Jockey, Stable } from "@/platform/game/types";
import { isHorseEligibleForRace } from "@/domains/race/simulation/eligibility";
import { calculateRaceSuitability } from "@/domains/race/simulation/entryScoring";
import { getTransportCostForRace } from "@/domains/race/simulation/transportCost";
import { MAX_HORSES_PER_STABLE_PER_RACE } from "@/domains/race/model/raceEntryConstants";
import { selectBestFreeAgentJockey } from "@/domains/jockey/simulation/selectFreeAgent";
import { generatePersonIdentity } from "@/domains/person/simulation/generator";

// Virtual player stable for scoring purposes
// Uses win-now personality with elite tier for competitive AI evaluation
const PLAYER_STABLE_CONFIG: Stable = {
  id: "player",
  name: "Player Stable",
  owner: generatePersonIdentity({
    id: "player",
    displayName: "Player",
    role: "owner",
    ageBand: "adult",
  }),
  personality: "win-now",
  tier: "elite",
  cash: 0,
  horses: [],
  reputation: 50,
  founded: 1,
  isMajor: true,
  colors: { primary: "#D4AF37", secondary: "#C0C0C0" },
  outposts: [],
};

export type AutoRegisterEntry = {
  horseId: string;
  horseName: string;
  raceId: string;
  raceName: string;
  raceDay: number;
  jockeyId: string | null;
  jockeyName: string;
  entryFee: number;
  jockeyFee: number;
  transportCost: number;
  totalCost: number;
  suitabilityScore: number;
  /** Set when this is the horse's next campaign goal race (an open class goal). */
  goalClass?: GoalClass;
};

export type AutoRegisterResult = {
  entries: AutoRegisterEntry[];
  skipped: { horseId: string; horseName: string; reason: string }[];
  totalCost: number;
  remainingCash: number;
  affordableCount: number;
};

/**
 * Check if a horse is already entered in any race
 * @param horse
 * @param enteredHorseIds
 */
function isHorseAlreadyEnteredInAnyRace(horse: Horse, enteredHorseIds: Set<string>): boolean {
  return enteredHorseIds.has(horse.id);
}

/**
 * Calculate transport cost for a race based on grade.
 * Thin re-export of the canonical utility in @/core/race/transportCost.
 * @param race
 */
export function calculateTransportCostForRace(race: Race): number {
  return getTransportCostForRace(race);
}

/**
 * Select the best jockey for a horse
 * Pattern from src/game/npcRaceEntry.ts:191-194
 * @param horse
 * @param jockeys
 */
export function selectBestJockey(horse: Horse, jockeys: Jockey[]): Jockey | null {
  // Check for retained jockey (player's contracted jockey)
  const retained = jockeys.find((j) => j.stableId === "player");
  if (retained) return retained;

  // Find freelance jockeys (not under contract)
  const freeAgents = jockeys.filter((j) => !j.stableId);
  if (freeAgents.length === 0) return null;

  // Use chemistry-aware selection (affinity + compatibility + fame)
  return selectBestFreeAgentJockey(horse, freeAgents);
}

/**
 * Calculate auto-register entries for player horses
 *
 * Uses AI suitability scoring to find the best race for each eligible horse,
 * assigns optimal jockey, and respects budget constraints.
 *
 * @param horses - All horses in game
 * @param races - All races in game
 * @param jockeys - All jockeys in game
 * @param cash - Current player cash
 * @param day - Current game day
 * @param daysAhead - Number of days to look ahead (default: 7)
 * @param minCashReserve - Minimum cash to preserve (default: 5000)
 * @param goals - Stable goals used to boost race suitability scores (optional)
 * @param bookingCapRemaining - Remaining daily automatic booking budget
 * @returns AutoRegisterResult with entries and skipped horses
 */
export function calculateAutoRegisterEntries(
  horses: Horse[],
  races: Race[],
  jockeys: Jockey[],
  cash: number,
  day: number,
  daysAhead: number = 7,
  minCashReserve: number = 5000,
  goals?: StableGoals,
  bookingCapRemaining: number = Number.POSITIVE_INFINITY,
): AutoRegisterResult {
  const progress = goals ? goalProgress(goals, horses, cash) : undefined;
  const entries: AutoRegisterEntry[] = [];
  const skipped: { horseId: string; horseName: string; reason: string }[] = [];

  // Pre-build O(1) lookups from race entries
  const enteredHorseIds = new Set<string>();
  const playerEntryCountByRace = new Map<string, number>();
  for (const race of races) {
    // A cancelled race keeps its entries; they must not hold a horse out of new races.
    if (race.cancelled) continue;
    let playerCount = 0;
    for (const entry of race.entries) {
      enteredHorseIds.add(entry.horseId);
      if (entry.ownership?.type === "player") playerCount++;
    }
    if (playerCount > 0) playerEntryCountByRace.set(race.id, playerCount);
  }

  // Filter eligible player horses
  const eligibleHorses = horses.filter((h) => {
    // Must be player owned
    if (h.ownership?.type !== "player") {
      return false;
    }

    // Must be active (not retired/deceased)
    if (h.lifecycleStatus !== "active") {
      return false;
    }

    // Must not be consigned to auction
    if (h.consignedSaleId) {
      return false;
    }

    // Must not be injured
    if (h.activeInjury) {
      return false;
    }

    // Must meet energy threshold (50% matches store.enterRace() validation)
    if (h.energy < 50) {
      return false;
    }

    // Must not already be entered in any race
    if (isHorseAlreadyEnteredInAnyRace(h, enteredHorseIds)) {
      return false;
    }

    return true;
  });

  // Get upcoming unresolved races
  const upcomingRaces = races.filter((r) => {
    // Race must not be resolved
    if (r.resolved) {
      return false;
    }

    if (r.cancelled) {
      return false;
    }

    // Race must be in the future
    if (r.day <= day) {
      return false;
    }

    // Race must be within lookahead window
    if (r.day > day + daysAhead) {
      return false;
    }

    // Race must not be full
    if (r.entries.length >= r.fieldSize) {
      return false;
    }

    return true;
  });

  // For each horse, find the best race
  const candidates: { horse: Horse; race: Race; score: number; goalClass?: GoalClass }[] = [];
  // Open campaign class goals: the horse is sent to its next race serving one
  // (soonest suitable race), instead of only nudging the score.
  const openGoal = (race: Race): GoalClass | null => {
    if (!goals || !progress || goals.weight <= 0) return null;
    const c = raceGoalClass(race);
    return c && (progress.classRemaining[c] ?? 0) > 0 ? c : null;
  };

  for (const horse of eligibleHorses) {
    let bestRace: Race | null = null;
    let bestScore = -Infinity;
    let goalRace: Race | null = null;
    let goalScore = -Infinity;
    let goalClass: GoalClass | null = null;

    for (const race of upcomingRaces) {
      // Check eligibility (age, gender, energy, pregnancy, win conditions, etc.)
      if (!isHorseEligibleForRace(horse, race, new Set(), day)) {
        continue;
      }

      // Check stable entry limit (max 2 per race)
      const stableEntries = playerEntryCountByRace.get(race.id) ?? 0;
      if (stableEntries >= MAX_HORSES_PER_STABLE_PER_RACE) {
        continue;
      }

      // Calculate suitability score using AI scoring
      const base = calculateRaceSuitability(horse, race, PLAYER_STABLE_CONFIG);
      const score = base > 0 ? base + goalRaceBonus(race, goals, progress).bonus : base;

      // Only consider positive scores (meaning the race is at least marginally suitable)
      if (score > 0 && score > bestScore) {
        bestScore = score;
        bestRace = race;
      }

      const gc = base > 0 ? openGoal(race) : null;
      if (
        gc &&
        (!goalRace || race.day < goalRace.day || (race.day === goalRace.day && score > goalScore))
      ) {
        goalRace = race;
        goalScore = score;
        goalClass = gc;
      }
    }

    if (goalRace && goalClass) {
      candidates.push({ horse, race: goalRace, score: goalScore, goalClass });
    } else if (bestRace) {
      candidates.push({ horse, race: bestRace, score: bestScore });
    } else {
      // No suitable race found for this horse
      skipped.push({
        horseId: horse.id,
        horseName: horse.name,
        reason: "No suitable races found",
      });
    }
  }

  // Goal races claim the budget first, then by suitability score (best first)
  candidates.sort((a, b) => Number(!!b.goalClass) - Number(!!a.goalClass) || b.score - a.score);

  // Calculate entries within budget
  let runningCost = 0;

  for (const { horse, race, score, goalClass } of candidates) {
    const jockey = selectBestJockey(horse, jockeys);
    const transportCost = calculateTransportCostForRace(race);
    const entryCost = race.entryFee + (jockey?.ridingFee ?? 0) + transportCost;

    if (runningCost + entryCost > bookingCapRemaining) {
      skipped.push({ horseId: horse.id, horseName: horse.name, reason: "Daily race booking cap" });
      continue;
    }

    // Check budget constraint
    if (cash - runningCost - entryCost < minCashReserve) {
      skipped.push({
        horseId: horse.id,
        horseName: horse.name,
        reason: "Budget constraint",
      });
      continue;
    }

    entries.push({
      horseId: horse.id,
      horseName: horse.name,
      raceId: race.id,
      raceName: race.name,
      raceDay: race.day,
      jockeyId: jockey?.id ?? null,
      jockeyName: jockey?.person?.biography?.displayName ?? jockey?.name ?? "Auto-assigned",
      entryFee: race.entryFee,
      jockeyFee: jockey?.ridingFee ?? 0,
      transportCost,
      totalCost: entryCost,
      suitabilityScore: score,
      ...(goalClass && { goalClass }),
    });

    runningCost += entryCost;
  }

  return {
    entries,
    skipped,
    totalCost: runningCost,
    remainingCash: cash - runningCost,
    affordableCount: entries.length,
  };
}
