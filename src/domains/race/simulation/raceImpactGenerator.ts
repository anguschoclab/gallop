import type { RaceSnapshot, PaceSnapshot } from "@/domains/race/model/engine/raceSnapshotTypes";
import type {
  AnyImpact,
  RaceResultImpact,
  PaceSampleImpact,
  NewsImpact,
  NarrativeArcUpdateImpact,
} from "@/platform/resolver/impacts";
import { computeSectionalSplits } from "@/domains/race/simulation/sectionalAnalysis";
import {
  generateRaceNews,
  generateG1SpotlightNews,
  generateFollowUpRaceNews,
} from "@/domains/narrative/simulation/newsGenerator";
import {
  checkCareerArcTrigger,
  type CareerArcState,
} from "@/domains/narrative/simulation/careerArcGenerator";
import type { StaffMember } from "@/domains/staff/model/staffTypes";
import type { Rng } from "@/shared/common/rng";
import { generateUUID } from "@/shared/uuid/uuid";
import { calculateClassBonus } from "@/shared/common/classBonus";
import type { Race, Horse, Jockey } from "@/platform/game/types";
import {
  generateHealthInjuryImpacts,
  generatePerformanceCareerImpacts,
  generateFinancialBreedingImpacts,
  generateJockeyStatsTrackingImpacts,
  generateRaceSummaryLog,
} from "@/domains/race/simulation/impacts";
import { isPlayerOwned } from "@/domains/horse/simulation/ownership";
import { isJumpsRace } from "@/domains/race/model/jumpsConstants";

/**
 * Props for the generateRaceImpacts function.
 */
export interface GenerateRaceImpactsProps {
  /** The completed race data */
  race: Race;
  /** Final race result positions and times for each participant */
  result: Array<{
    horseId: string;
    position: number;
    time: number;
    dnfReason?: import("@/domains/race/model/jumpsConstants").DnfReason;
  }>;
  /** The field of runners with lane and gate data */
  runners: Array<{
    horseId: string;
    gate?: number;
    lane?: number;
    dnfReason?: import("@/domains/race/model/jumpsConstants").DnfReason;
  }>;
  /** Current horse population (can be an array or a pre-indexed Map) */
  horses: Horse[] | Map<string, Horse>;
  /** Current jockey population (can be an array or a pre-indexed Map) */
  jockeys: Jockey[] | Map<string, Jockey>;
  /** Game day of the race resolution */
  newDay: number;
  /** Active staff members with potential bonuses */
  hiredStaff?: StaffMember[];
  /** Optional random number generator for stochastic events (e.g., injuries) */
  rng?: Rng;
  /** Optional detailed race snapshots for replay/summary purposes */
  snapshots?: RaceSnapshot[];
  /** Optional pace snapshots at 25/50/75% progress for pace map visualization */
  paceSnapshots?: PaceSnapshot[];
  /** Speed pars for Beyer speed figure calculation, indexed by distance */
  calibratedPars: Record<number, number>;
  /** Optional current weather state for the race's track (for injury risk). */
  raceWeatherState?: import("@/domains/weather/model/weatherTypes").WeatherState;
  /** Active syndicates for shareholder satisfaction tracking (Phase 5) */
  syndicates?: Record<string, import("@/domains/breeding/model/types").Syndicate>;
  /** Player stakes in rival horses, keyed by horse id (prize split + prestige) */
  rivalStakes?: Record<string, import("@/domains/syndicates/model/rivalStakes").RivalStake>;
  /** Per-horse career arc states for narrative tracking */
  narrativeArcs?: Record<string, CareerArcState>;
  /** Optional UUID provider callback for deterministic bulk ID generation */
  getId?: () => string;
}

/**
 * Generate all state impacts resulting from a completed race.
 *
 * This function orchestrates the post-race resolution logic, including:
 * - Result recording and history updates
 * - Energy expenditure and injury rolls
 * - Performance metrics (Beyer Figures) with genetic dampeners
 * - Financial transactions (prize money, jockey fees)
 * - Reputation and fame updates
 * - Career milestones (Triple Crown progress, blue hen status, stud fees)
 * - Narrative and news generation
 *
 * @param props - Impact generation properties
 * @param props.race - The completed race data
 * @param props.result - Final race result positions and times for each participant
 * @param props.runners - The field of runners with lane and gate data
 * @param props.horses - Current horse population (can be an array or a pre-indexed Map)
 * @param props.jockeys - Current jockey population (can be an array or a pre-indexed Map)
 * @param props.newDay - Game day of the race resolution
 * @param props.hiredStaff - Active staff members with potential bonuses
 * @param props.rng - Optional random number generator for stochastic events (e.g., injuries)
 * @param props.snapshots - Optional detailed race snapshots for replay/summary purposes
 * @param props.paceSnapshots - Optional pace snapshots at 25/50/75% progress for pace map visualization
 * @param props.calibratedPars - Speed pars for Beyer speed figure calculation, indexed by distance
 * @param props.raceWeatherState
 * @param props.syndicates
 * @param props.rivalStakes
 * @param props.narrativeArcs
 * @param props.getId - Optional UUID provider callback for deterministic bulk ID generation
 * @returns Array of impacts to be applied to the game state by the resolver
 */
export function generateRaceImpacts({
  race,
  result,
  runners,
  horses,
  jockeys,
  newDay,
  hiredStaff = [],
  rng,
  snapshots = [],
  paceSnapshots = [],
  calibratedPars,
  raceWeatherState,
  syndicates,
  rivalStakes,
  narrativeArcs,
  getId,
}: GenerateRaceImpactsProps): AnyImpact[] {
  try {
    const impacts: AnyImpact[] = [];
    const classBonus = calculateClassBonus(race.graded?.grade, race.raceClass);

    // Build the weather context for injury rolls (passed to rollForInjury).
    const injuryWeatherCtx = {
      weather: race.weather,
      trackCondition: race.trackCondition,
      pattern: raceWeatherState?.pattern,
      tempC: raceWeatherState?.tempC,
      windKph: raceWeatherState?.windKph,
      snow: raceWeatherState?.pattern === "snow",
    };

    // Normalize collections to Maps for O(1) lookups
    const horseMap =
      horses instanceof Map
        ? (horses as Map<string, Horse>)
        : new Map(horses.map((h) => [h.id, h]));
    const jockeyMap =
      jockeys instanceof Map
        ? (jockeys as Map<string, Jockey>)
        : new Map(jockeys.map((j) => [j.id, j]));

    const runnersMap = new Map(runners.map((run) => [run.horseId, run]));
    const entriesMap = new Map(race.entries.map((e) => [e.horseId, e]));

    // 1. Record the overall race result
    impacts.push({
      id: getId ? getId() : generateUUID(rng),
      intentId: "",
      day: newDay,
      phase: "raceResolution",
      logLevel: "always",
      type: "race_result",
      raceId: race.id,
      results: result.map(({ horseId, position, time, dnfReason }) => ({
        horseId,
        position,
        time,
        dnfReason,
      })),
      snapshots,
      paceSnapshots,
      reason: "Race resolved",
    } as RaceResultImpact);

    // Compute sectional splits if snapshots are available
    if (snapshots && snapshots.length > 0) {
      race.sectionalSplits = computeSectionalSplits(snapshots, race.distance);
    }

    const splitEntryMaps =
      race.sectionalSplits?.map((split) => new Map(split.entries.map((e) => [e.horseId, e]))) ?? [];

    // 2. Process per-horse consequences
    for (const r of result) {
      const horse = horseMap.get(r.horseId);
      if (!horse) continue;

      const runnerRaw = runnersMap.get(r.horseId);
      const dnfReason = runnerRaw?.dnfReason ?? r.dnfReason;
      const runner = runnerRaw ? { ...runnerRaw, dnfReason } : undefined;
      const entry = entriesMap.get(horse.id);

      // Health & injury (energy, injury roll, insurance payout)
      impacts.push(
        ...generateHealthInjuryImpacts(
          horse,
          newDay,
          hiredStaff,
          injuryWeatherCtx,
          rng,
          getId,
          dnfReason,
        ),
      );

      // Performance & career (form, fame, beyer, recovery, pattern jump, race history, TC, trainer)
      const { impacts: perfImpacts, beyerValue } = generatePerformanceCareerImpacts(
        horse,
        r,
        race,
        runner,
        classBonus,
        calibratedPars,
        splitEntryMaps,
        result.length,
        newDay,
        hiredStaff,
        rng,
        entry,
        getId,
      );
      impacts.push(...perfImpacts);

      // Financial & breeding (prize money, jockey fees, affinity, breeding)
      impacts.push(
        ...generateFinancialBreedingImpacts(
          horse,
          r,
          race,
          entry,
          jockeyMap,
          horseMap,
          syndicates,
          beyerValue,
          newDay,
          rng,
          getId,
          rivalStakes,
        ),
      );

      // Jockey stats & tracking (career stats, apprentice progression, percentage fees)
      impacts.push(
        ...generateJockeyStatsTrackingImpacts(horse, r, race, entry, jockeyMap, newDay, rng, getId),
      );
    }

    // 8. Analytics: Global pace samples for handicapping logic.
    // Skipped for jumps races — an obstacle-race winner's time would corrupt
    // the flat-racing calibrated pars and downstream Beyer figures.
    if (result.length > 0 && !isJumpsRace(race)) {
      const winner = result[0];
      impacts.push({
        id: getId ? getId() : generateUUID(rng),
        intentId: "",
        day: newDay,
        phase: "raceResolution",
        logLevel: "conditional",
        type: "pace_sample",
        distance: race.distance,
        time: winner.time,
        reason: `Pace sample from ${race.name}`,
      } as PaceSampleImpact);
    }

    // 9. Narrative: Generate race summary logs for the player
    const ownedHorses = result.filter((r) => {
      const h = horseMap.get(r.horseId);
      return h && isPlayerOwned(h);
    });
    const summaryLog = generateRaceSummaryLog(ownedHorses, race, horseMap, newDay, rng, getId);
    if (summaryLog) {
      impacts.push(summaryLog);
    }

    // 10. Narrative: Dynamic news generation for major races
    if (rng) {
      const newsItem = generateRaceNews(race, result, Array.from(horseMap.values()), newDay, rng);
      if (newsItem) {
        impacts.push({
          id: getId ? getId() : generateUUID(rng),
          intentId: "",
          day: newDay,
          phase: "raceResolution",
          logLevel: "always",
          type: "news_item",
          newsItem,
        } as NewsImpact);
      }

      // 10b. Narrative: G1 Spotlight News for elite-rated G1 winners
      const spotlightNews = generateG1SpotlightNews(
        race,
        result,
        Array.from(horseMap.values()),
        newDay,
        rng,
      );
      if (spotlightNews) {
        impacts.push({
          id: getId ? getId() : generateUUID(rng),
          intentId: "",
          day: newDay,
          phase: "raceResolution",
          logLevel: "always",
          type: "news_item",
          newsItem: spotlightNews,
        } as NewsImpact);
      }

      // 10c. Narrative: Follow-up news for player-owned G1/G2 podium finishers
      for (const r of ownedHorses) {
        if (r.position < 1 || r.position > 3) continue;
        const horse = horseMap.get(r.horseId);
        if (!horse) continue;
        const followUpNews = generateFollowUpRaceNews(race, horse, r.position, newDay, rng);
        if (followUpNews) {
          impacts.push({
            id: getId ? getId() : generateUUID(rng),
            intentId: "",
            day: newDay,
            phase: "raceResolution",
            logLevel: "always",
            type: "news_item",
            newsItem: followUpNews,
          } as NewsImpact);
        }
      }

      // 10d. Narrative: Career arc triggers for player-owned horses
      for (const r of ownedHorses) {
        const horse = horseMap.get(r.horseId);
        if (!horse) continue;
        const arcState = narrativeArcs?.[horse.id];
        const { newsItem: arcNews, newArcState } = checkCareerArcTrigger(
          horse,
          arcState,
          race,
          r.position,
          newDay,
          rng,
        );
        if (arcNews) {
          impacts.push({
            id: getId ? getId() : generateUUID(rng),
            intentId: "",
            day: newDay,
            phase: "raceResolution",
            logLevel: "always",
            type: "news_item",
            newsItem: arcNews,
          } as NewsImpact);
        }
        if (newArcState !== arcState) {
          impacts.push({
            id: getId ? getId() : generateUUID(rng),
            intentId: "",
            day: newDay,
            phase: "raceResolution",
            logLevel: "always",
            type: "narrative_arc_update",
            arcState: newArcState,
          } as NarrativeArcUpdateImpact);
        }
      }
    }

    return impacts;
  } catch (error) {
    console.error("Error in generateRaceImpacts:", error);
    // Return empty impacts array on error to prevent corruption
    return [];
  }
}
