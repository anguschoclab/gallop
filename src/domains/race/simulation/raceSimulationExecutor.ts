import { buildRaceField, rngForRace } from "@/domains/race/simulation/raceSimulationService";
import { runRaceToCompletion } from "@/domains/race/simulation/engine/simulation";
import { getCourseForRace } from "@/shared/data/accessors/tracksAccessor";
import type { Race, Horse, Jockey, Stable, RaceRunner } from "@/platform/game/types";
import { makePlayerOwned, makeUnowned } from "@/domains/horse/simulation/ownership";
import { asHorseId, asJockeyId } from "@/shared/types/branded";
import type { StaffMember } from "@/domains/staff/model/staffTypes";
import type { RaceSnapshot, PaceSnapshot } from "@/domains/race/model/engine/raceSnapshotTypes";
import type { NpcAIManager } from "@/domains/agents/simulation/npcCycleAI";
import { DEFAULT_DT, defaultMaxTime } from "@/domains/race/model/engine/constants";
import type { RunnerFactorLedger } from "@/domains/race/simulation/factorLedger";
import { getJockeyName } from "@/domains/jockey/model/jockeyPerson";
import {
  isJumpsDiscipline,
  computeFencePositions,
  type DnfReason,
} from "@/domains/race/model/jumpsConstants";
import { createRng, hashStr } from "@/shared/common/rng";

export interface RaceSimulationResult {
  raceId: string;
  result: Array<{ horseId: string; position: number; time: number; dnfReason?: DnfReason }>;
  runners: RaceRunner[];
  snapshots: RaceSnapshot[];
  paceSnapshots: PaceSnapshot[];
  factorLedgers: Record<string, RunnerFactorLedger>;
}

/**
 * Project a physics Runner (from RaceSimulationSession / buildRaceField) into
 * the slim serializable RaceRunner carried by results and resolution intents.
 * @param r
 * @param r.horseId
 * @param r.name
 * @param r.silk
 * @param r.isPlayer
 * @param r.jockey
 * @param r.jockey.id
 * @param r.getJockeyName(jockey)
 * @param r.jockey.name
 * @param r.gate
 * @param r.lane
 * @param r.runningStyle
 * @param r.jockeyInstructions
 * @param r.dnfReason
 */
export function toRaceRunner(r: {
  horseId: string;
  name: string;
  silk: string;
  isPlayer: boolean;
  jockey?: { id?: string; name?: string };
  gate?: number;
  lane?: number;
  runningStyle?: RaceRunner["runningStyle"];
  jockeyInstructions?: RaceRunner["jockeyInstructions"];
  dnfReason?: RaceRunner["dnfReason"];
}): RaceRunner {
  return {
    horseId: asHorseId(r.horseId),
    name: r.name,
    silk: r.silk,
    ownership: r.isPlayer ? makePlayerOwned() : makeUnowned(),
    jockeyId: asJockeyId(r.jockey?.id || "ai"),
    jockeyName: r.jockey?.name || "AI Jockey",
    gate: r.gate,
    lane: r.lane,
    dnfReason: r.dnfReason,
    runningStyle: r.runningStyle,
    jockeyInstructions: r.jockeyInstructions
      ? {
          ridingStyle: r.jockeyInstructions.ridingStyle,
          earlyPosition: r.jockeyInstructions.earlyPosition,
          moveTiming: r.jockeyInstructions.moveTiming,
          aggressiveness: r.jockeyInstructions.aggressiveness,
        }
      : undefined,
  };
}

/**
 * Simulates a race to completion.
 *
 * @param race - The race to simulate
 * @param horses - All horses in the game state
 * @param jockeys - All jockeys in the game state
 * @param hiredStaff - Optional staff members with active bonuses
 * @param npcStables - Optional array of NPC stables
 * @param npcAIManager - Optional AI manager for NPC decision making
 * @param currentDay - Current game day
 * @param recordSnapshots - Whether to record detailed race snapshots (default: only if player horse involved)
 * @param weatherPattern
 * @param windKph
 * @param windDirectionDeg
 * @returns Race simulation result including final positions and optional snapshots
 */
export function simulateRace(
  race: Race,
  horses: Horse[] | Map<string, Horse>,
  jockeys: Jockey[] | Map<string, Jockey>,
  hiredStaff?: StaffMember[],
  npcStables?: Stable[] | Map<string, Stable>,
  npcAIManager?: NpcAIManager,
  currentDay?: number,
  recordSnapshots?: boolean,
  weatherPattern?: import("@/domains/weather/model/weatherTypes").SimWeatherPattern,
  windKph?: number,
  windDirectionDeg?: number,
): RaceSimulationResult {
  const horsesArray = Array.isArray(horses) ? horses : Array.from(horses.values());
  const jockeysArray = Array.isArray(jockeys) ? jockeys : Array.from(jockeys.values());
  const npcStablesArray = npcStables
    ? Array.isArray(npcStables)
      ? npcStables
      : Array.from(npcStables.values())
    : undefined;

  const { runners, fillerHorses } = buildRaceField({
    race,
    horses: horsesArray,
    jockeys: jockeysArray,
    hiredStaff,
    npcStables: npcStablesArray,
    npcAIManager,
    currentDay,
    weatherPattern,
  });

  const rng = rngForRace(race);
  const course = getCourseForRace(race);

  // Default to recording snapshots only if a player-owned horse is in the field
  const shouldRecord = recordSnapshots ?? runners.some((r) => r.isPlayer);

  // Use coarser timestep for non-player races to reduce simulation cost 4x.
  // Player races keep DEFAULT_DT (0.1) for accuracy and replay fidelity.
  const hasPlayerHorse = runners.some((r) => r.isPlayer);
  const dt = hasPlayerHorse ? DEFAULT_DT : 0.4;
  const maxTime = defaultMaxTime(race.distance);

  // Jumps races: lay out fences from a dedicated stream so the race rng
  // sequence is untouched (flat parity when discipline is unset).
  const jumps = isJumpsDiscipline(race.discipline)
    ? {
        discipline: race.discipline as "hurdle" | "chase",
        fencePositions: computeFencePositions(
          race.distance,
          race.discipline as "hurdle" | "chase",
          createRng(hashStr(`${race.id}:fences`)),
        ),
      }
    : undefined;

  const { result, snapshots, paceSnapshots, factorLedgers } = runRaceToCompletion(
    runners,
    race.distance,
    rng,
    dt,
    maxTime,
    course,
    shouldRecord,
    windKph,
    windDirectionDeg,
    jumps,
  );

  // Merge DNF reasons onto the runners so resolution can read them.
  if (jumps) {
    const byHorse = new Map(result.map((r) => [r.horseId, r.dnfReason]));
    for (const r of runners) {
      const reason = byHorse.get(r.horseId);
      if (reason) r.dnfReason = reason;
    }
  }

  // Dev assertion: if any runner never finished, the maxTime bound is too tight.
  if (import.meta.env?.DEV || process.env?.NODE_ENV === "development") {
    const unfinished = result.filter((r) => !Number.isFinite(r.time) && !r.dnfReason);
    if (unfinished.length > 0) {
      console.warn(
        `[raceSimulationExecutor] ${unfinished.length} runner(s) did not finish within maxTime=${maxTime}s for race ${race.id} (${race.distance}m).`,
      );
    }
  }

  return {
    raceId: race.id,
    result,
    runners: runners.map(toRaceRunner),

    snapshots,
    paceSnapshots,
    factorLedgers,
  };
}
