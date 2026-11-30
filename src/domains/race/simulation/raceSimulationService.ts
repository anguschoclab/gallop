import type { Horse, Race, Jockey, Stable } from "@/platform/game/types";
import { getStableId } from "@/domains/horse/simulation/ownership";
import { stepRunner, computePaceContext } from "@/domains/race/simulation/engine/simulation";
import {
  buildRunner,
  getConditionsModifier,
  type Runner,
} from "@/domains/race/simulation/engine/runnerBuilder";
import type { CourseSpecification } from "@/shared/data/accessors/tracksAccessor";
import { generateHorse } from "@/domains/horse/simulation/horseFactory";
import { generateJockey } from "@/domains/jockey/simulation/generator";
import { calculateClassBonus } from "@/shared/common/classBonus";
import { type Rng } from "@/shared/common/rng";
import { rngForRace } from "@/domains/race/simulation/rngForRace";
export { rngForRace };
import { calculateAssignedWeight } from "@/domains/race/simulation/entryScoring";
import type { NpcAIManager } from "@/domains/agents/simulation/npcCycleAI";
import type { StaffMember } from "@/domains/staff/model/staffTypes";
import type { RunnerBonuses } from "@/domains/race/simulation/engine/runnerBuilder";
import { MIN_GATE, GATE_SORT_FALLBACK } from "@/domains/race/model/gateConstants";
import { isJumpsDiscipline } from "@/domains/race/model/jumpsConstants";

/**
 * Race simulation orchestration with dependency injection
 * Extracted from: race.$raceId.tsx
 */

export interface RaceSimulationDependencies {
  race: Race;
  horses: Horse[];
  jockeys: Jockey[];
  npcStables?: Stable[];
  npcAIManager?: NpcAIManager;
  currentDay?: number;
  hiredStaff?: StaffMember[];
  /** Optional granular weather pattern (prefers SimWeatherPattern over legacy race.weather). */
  weatherPattern?: import("@/domains/weather/model/weatherTypes").SimWeatherPattern;
}

export interface SimulationResult {
  horseId: string;
  position: number;
  time: number;
}

// Seed any race simulation off the race id so reruns are reproducible.
// rngForRace moved to @/core/race/rngForRace; re-exported above.

export interface RaceFieldResult {
  runners: Runner[];
  /** Filler Horse objects generated to pad the field. Callers should persist
   *  these into state.horses so that resolveRace can find them by ID. */
  fillerHorses: Horse[];
}

/**
 * Builds the full field of runners for a race simulation.
 * Includes user entries and generates AI filler horses to meet the required field size.
 * Conditions like track surface and weather are factored into the runner statistics at this stage.
 *
 * @param {RaceSimulationDependencies} dependencies - The objects required for building the field (race, horses, jockeys, etc.).
 * @returns {RaceFieldResult} An object containing the final list of runners and any generated filler horses.
 */
export function buildRaceField(dependencies: RaceSimulationDependencies): RaceFieldResult {
  const {
    race,
    horses,
    npcStables,
    npcAIManager,
    currentDay,
    hiredStaff = [],
    weatherPattern,
  } = dependencies;
  const conditions = getConditionsModifier(race);
  const fillerHorses: Horse[] = [];
  const fillerJockeys: Jockey[] = [];
  const surface = race.surface || race.graded?.surface;
  const rng = rngForRace(race);

  // 1. Prepare the full list of entry data (carry gate from pre-assigned draws)
  const entriesData: {
    horseId: string;
    isPlayer: boolean;
    jockeyId?: string;
    weight?: number;
    gate?: number;
  }[] = [];
  for (const entry of race.entries) {
    entriesData.push({
      horseId: entry.horseId,
      isPlayer: entry.ownership?.type === "player",
      jockeyId: entry.jockeyId,
      weight: entry.weight,
      gate: entry.gate,
    });
  }

  // 2. Fill remaining spots with AI horses
  const tier = getTierForRaceClass(race.raceClass);
  const jumpBias = isJumpsDiscipline(race.discipline);
  while (entriesData.length < race.fieldSize) {
    const aiHorse = generateHorse({ tier, jumpBias }, rng);
    fillerHorses.push(aiHorse);
    const jk = generateJockey({ tier, rng });
    fillerJockeys.push(jk);
    const weight = calculateAssignedWeight(aiHorse, race);
    entriesData.push({ horseId: aiHorse.id, isPlayer: false, jockeyId: jk.id, weight });
  }

  // Empty-field guard: always return at least 1 runner so downstream
  // simulation doesn't have to handle a completely empty field.
  if (entriesData.length === 0) {
    const aiHorse = generateHorse({ tier, jumpBias }, rng);
    fillerHorses.push(aiHorse);
    const jk = generateJockey({ tier, rng });
    fillerJockeys.push(jk);
    const weight = calculateAssignedWeight(aiHorse, race);
    entriesData.push({ horseId: aiHorse.id, isPlayer: false, jockeyId: jk.id, weight });
  }

  // 3. Assign gates: respect pre-assigned gates, shuffle the rest
  const preAssigned = entriesData.filter((e) => e.gate !== undefined);
  const unassigned = entriesData.filter((e) => e.gate === undefined);

  const usedGates = new Set(preAssigned.map((e) => e.gate!));
  const totalSize = entriesData.length;
  const remainingGates: number[] = [];
  for (let b = MIN_GATE; b <= totalSize; b++) {
    if (!usedGates.has(b)) {
      remainingGates.push(b);
    }
  }

  // Shuffle unassigned entries using Fisher-Yates with race-seeded RNG
  const shuffledUnassigned = [...unassigned];
  for (let i = shuffledUnassigned.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [shuffledUnassigned[i], shuffledUnassigned[j]] = [shuffledUnassigned[j], shuffledUnassigned[i]];
  }

  // Assign remaining gates to shuffled unassigned entries
  for (let i = 0; i < shuffledUnassigned.length; i++) {
    shuffledUnassigned[i].gate = remainingGates[i];
  }

  // Merge and sort by gate number for final runner order
  const allWithGates = [...preAssigned, ...shuffledUnassigned].sort(
    (a, b) => (a.gate ?? GATE_SORT_FALLBACK) - (b.gate ?? GATE_SORT_FALLBACK),
  );

  // 4. Build the final Runner objects with assigned gates
  const horseMap =
    horses instanceof Map ? (horses as Map<string, Horse>) : new Map(horses.map((h) => [h.id, h]));
  const jockeyMap =
    dependencies.jockeys instanceof Map
      ? (dependencies.jockeys as Map<string, Jockey>)
      : new Map(dependencies.jockeys.map((j) => [j.id, j]));
  for (const jk of fillerJockeys) {
    jockeyMap.set(jk.id, jk);
  }
  const stableMap =
    npcStables instanceof Map
      ? (npcStables as Map<string, Stable>)
      : npcStables
        ? new Map(npcStables.map((s) => [s.id, s]))
        : new Map();
  const fillerMap = new Map(fillerHorses.map((h) => [h.id, h]));

  // Pre-group staff by stableId for O(1) lookup inside the runner loop
  const staffByStable = new Map<string, StaffMember[]>();
  for (const s of hiredStaff) {
    const key = s.stableId ?? "";
    const list = staffByStable.get(key) ?? [];
    list.push(s);
    staffByStable.set(key, list);
  }

  const runners: Runner[] = [];
  for (let i = 0; i < allWithGates.length; i++) {
    const entryData = allWithGates[i];
    const gate = entryData.gate!;

    // Find the horse
    const horse = horseMap.get(entryData.horseId) || fillerMap.get(entryData.horseId);

    if (horse) {
      const jockeyObj = entryData.jockeyId ? jockeyMap.get(entryData.jockeyId) : undefined;
      // Get stable for AI-driven decisions
      const horseStableId = getStableId(horse);
      const stableObj = horseStableId ? stableMap.get(horseStableId) : undefined;

      // Get staff for this stable - optimize with Map for role lookup
      const stableId = horseStableId ?? "";
      const staffForStable = staffByStable.get(stableId) ?? [];
      const staffRoleMap = new Map(staffForStable.map((s) => [s.role, s]));

      const farrier = staffRoleMap.get("farrier");
      const groom = staffRoleMap.get("groom");

      const runnerBonuses: RunnerBonuses = {
        farrier: farrier?.bonusValue,
        groom: groom?.bonusValue,
      };

      runners.push(
        buildRunner(
          horse,
          entryData.isPlayer,
          race.distance,
          surface ?? null,
          conditions,
          gate,
          jockeyObj,
          entryData.weight,
          race.handedness,
          npcAIManager,
          currentDay,
          stableObj,
          race,
          runnerBonuses,
          weatherPattern,
        ),
      );
    }
  }

  populateRivalHorseIds(runners, npcAIManager, npcStables);

  return { runners, fillerHorses };
}

/**
 * Populate rivalHorseIds on each runner based on NPC stable relationships.
 * Horses from stables with trust < -40 (rivalry threshold) are marked as rivals.
 *
 * @param runners - All runners in the race
 * @param npcAIManager - Optional NPC AI manager with stable states
 * @param npcStables - Optional NPC stables list
 */
function populateRivalHorseIds(
  runners: Runner[],
  npcAIManager?: NpcAIManager,
  npcStables?: Stable[],
): void {
  if (!npcAIManager || !npcStables) return;

  // Build a map of stableId -> rival stableIds
  const stableRivals = new Map<string, Set<string>>();
  for (const [stableId, state] of Object.entries(npcAIManager.stableStates)) {
    if (!state.npcRelationships) continue;
    const rivals = new Set<string>();
    for (const [otherStableId, rel] of Object.entries(state.npcRelationships)) {
      if (rel.trust < -40) {
        rivals.add(otherStableId);
      }
    }
    if (rivals.size > 0) {
      stableRivals.set(stableId, rivals);
    }
  }

  if (stableRivals.size === 0) return;

  // Build a map of stableId -> horseIds in this race
  const stableHorsesInRace = new Map<string, string[]>();
  for (const runner of runners) {
    const stableId = getStableId(runner.horse);
    if (stableId) {
      const list = stableHorsesInRace.get(stableId) ?? [];
      list.push(runner.horseId);
      stableHorsesInRace.set(stableId, list);
    }
  }

  // For each runner, find rival horses from rival stables in this race
  for (const runner of runners) {
    const stableId = getStableId(runner.horse);
    if (!stableId) continue;
    const rivals = stableRivals.get(stableId);
    if (!rivals) continue;

    const rivalHorseIds: string[] = [];
    for (const rivalStableId of rivals) {
      const horsesInRace = stableHorsesInRace.get(rivalStableId);
      if (horsesInRace) {
        for (const id of horsesInRace) {
          if (id !== runner.horseId) rivalHorseIds.push(id);
        }
      }
    }
    if (rivalHorseIds.length > 0) {
      runner.rivalHorseIds = rivalHorseIds;
    }
  }
}

/**
 * Simulates a single time step for all runners in the field.
 * Updates runner positions, detects finishers, and maintains the current pace context.
 *
 * @param {Runner[]} runners - All runners currently participating in the race.
 * @param {number} dt - The time delta for the step in seconds.
 * @param {number} simTime - Total elapsed simulation time in seconds.
 * @param {number} distance - The total race distance in meters.
 * @param {Rng} rng - Seeded random number generator.
 * @param {CourseSpecification} [course] - Optional track geometry and turn specifications.
 * @param {number} [windKph] - Optional wind speed in kilometres per hour.
 * @param {number} [windDirectionDeg] - Optional wind direction in degrees.
 * @returns {Object} Status indicating if the race is still running and the latest finish order.
 */
export function simulateStep(
  runners: Runner[],
  dt: number,
  simTime: number,
  distance: number,
  rng: Rng,
  course?: CourseSpecification,
  windKph?: number,
  windDirectionDeg?: number,
): { stillRunning: boolean; finishOrder: SimulationResult[] } {
  const finishOrder: SimulationResult[] = [];
  let stillRunning = false;

  // Compute pace context for the full field so drafting, pace pressure,
  // and closer bonuses work identically to runRaceToCompletion.
  const pace = computePaceContext(runners, distance);

  // Sort runners by position for correct drafting / blocking lookups.
  const sortedField = [...runners].sort((a, b) => b.position - a.position);

  // Compute rank-from-front once per tick to avoid O(n²) per runner
  const rankMap = new Map<string, number>();
  let aliveRank = 0;
  for (const o of sortedField) {
    if (o.finishTime === null) {
      rankMap.set(o.horseId, aliveRank);
      aliveRank++;
    }
  }

  for (const runner of runners) {
    if (runner.finishTime === null) {
      stepRunner(
        runner,
        dt,
        simTime,
        distance,
        rng,
        sortedField,
        pace,
        course,
        rankMap.get(runner.horseId),
        aliveRank,
        windKph,
        windDirectionDeg,
      );
      if (runner.finishTime !== null) {
        finishOrder.push({
          horseId: runner.horseId,
          position: finishOrder.length + 1,
          time: runner.finishTime,
        });
      } else {
        stillRunning = true;
      }
    }
  }

  return { stillRunning, finishOrder };
}

/**
 * Get the appropriate AI horse tier for a race class.
 *
 * @param raceClass - The classification of the race
 * @returns "elite", "mid", or "budget"
 */
function getTierForRaceClass(raceClass: Race["raceClass"]): "budget" | "mid" | "elite" {
  const tierMap: Record<Race["raceClass"], "budget" | "mid" | "elite"> = {
    Group: "elite",
    Graded: "elite",
    Stakes: "mid",
    Listed: "mid",
    Handicap: "mid",
    Allowance: "mid",
    OptionalClaiming: "mid",
    StarterAllowance: "mid",
    StarterHandicap: "mid",
    MaidenStakes: "mid",
    Maiden: "budget",
    MaidenSpecialWeight: "budget",
    MaidenClaiming: "budget",
    MaidenOptionalClaiming: "budget",
    Claiming: "budget",
  };
  return tierMap[raceClass] || "budget";
}

/**
 * Calculates any class-based performance bonuses applicable to the race.
 *
 * @param {Race} race - The race object.
 * @returns {number} The calculated class bonus value.
 */
export function getRaceClassBonus(race: Race): number {
  return calculateClassBonus(race.graded?.grade, race.raceClass);
}
