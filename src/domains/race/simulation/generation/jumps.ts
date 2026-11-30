/**
 * generation/jumps.ts - National Hunt (jumps) race generator
 *
 * Generates hurdle and steeplechase races inside the real NH distance bands
 * (Two-Mile through Marathon), with format-appropriate names, age minimums
 * (3+ hurdles, 4+ chases), and fence counts.
 */

import type { Race, RaceClass } from "@/domains/race/simulation/types";
import type { Track } from "@/shared/data/accessors/tracksAccessor";
import type { Rng } from "@/shared/common/rng";
import { generateUUID } from "@/shared/uuid/uuid";
import { rand } from "@/shared/common/random";
import { randomWeather } from "@/domains/race/simulation/environment";
import { randomTrackConditionWithClimateBias } from "@/domains/race/simulation/trackConditions";
import { generateRaceName } from "@/domains/race/simulation/naming/raceNameGenerator";
import { CLASS_CONFIG } from "@/domains/race/simulation/generation/raceGen";
import {
  JUMPS_DISTANCE_BANDS,
  computeFencePositions,
  jumpRacingShare,
} from "@/domains/race/model/jumpsConstants";
import {
  EUROPE_PURSE_MULTIPLIER,
  EUROPE_FIELD_SIZE_MIN,
  EUROPE_FIELD_SIZE_MAX,
} from "@/domains/race/model/raceClassificationConstants";

const JUMPS_CLASS_DISTRIBUTION: { class: RaceClass; probability: number }[] = [
  { class: "Maiden", probability: 0.3 },
  { class: "Allowance", probability: 0.35 },
  { class: "Handicap", probability: 0.3 },
  { class: "Listed", probability: 0.025 },
  { class: "Stakes", probability: 0.025 },
];

/** Distance-band weights: two-mile and intermediate trips dominate NH cards. */
const BAND_WEIGHTS: { band: keyof typeof JUMPS_DISTANCE_BANDS; w: number }[] = [
  { band: "two_mile", w: 0.3 },
  { band: "intermediate", w: 0.3 },
  { band: "staying", w: 0.2 },
  { band: "long", w: 0.15 },
  { band: "marathon", w: 0.05 },
];

function pickDiscipline(rng: Rng): "hurdle" | "chase" {
  // Hurdles slightly more common than chases (juvenile/novice program)
  return rng.next() < 0.55 ? "hurdle" : "chase";
}

function pickClass(rng: Rng): RaceClass {
  const r = rng.next();
  let cumulative = 0;
  for (const d of JUMPS_CLASS_DISTRIBUTION) {
    cumulative += d.probability;
    if (r < cumulative) return d.class;
  }
  return "Allowance";
}

function pickDistance(rng: Rng): number {
  const r = rng.next();
  let cumulative = 0;
  let band = BAND_WEIGHTS[0].band;
  for (const b of BAND_WEIGHTS) {
    cumulative += b.w;
    if (r < cumulative) {
      band = b.band;
      break;
    }
  }
  const spec = JUMPS_DISTANCE_BANDS[band];
  // 100m granularity inside the band
  return rand(Math.ceil(spec.min / 100), Math.floor(spec.max / 100), rng) * 100;
}

/**
 * Generate a single jumps race for a track.
 *
 * @param track - Venue (jump-flagged tracks only)
 * @param day - Current game day
 * @param rng - Seeded rng
 * @param usedNames - Set of already-used race names on this card
 * @param discipline - Optional forced format ("hurdle"/"chase")
 */
export function generateJumpRace(
  track: Track,
  day: number,
  rng: Rng,
  usedNames?: Set<string>,
  discipline?: "hurdle" | "chase",
): Race {
  const format = discipline ?? pickDiscipline(rng);
  const raceClass = pickClass(rng);
  const cfg = CLASS_CONFIG[raceClass];
  const distance = pickDistance(rng);
  const fencePositions = computeFencePositions(distance, format, rng);

  const name = generateRaceName({
    track,
    raceClass,
    usedNames,
    surface: "Turf",
    distance,
    discipline: format,
    rng,
  });

  return {
    id: generateUUID(rng),
    name,
    day,
    distance,
    raceClass,
    entryFee: cfg.entry,
    purse: Math.round(cfg.purse * EUROPE_PURSE_MULTIPLIER),
    minStat: cfg.minStat,
    fieldSize: rand(EUROPE_FIELD_SIZE_MIN, EUROPE_FIELD_SIZE_MAX, rng),
    entries: [],
    resolved: false,
    weather: randomWeather(rng),
    trackCondition: randomTrackConditionWithClimateBias(rng, "cool", "turf"),
    trackId: track.id,
    surface: "Turf",
    isHandicap: raceClass === "Handicap",
    discipline: format,
    raceFormat: format,
    fenceCount: fencePositions.length,
    restrictions: { minAge: format === "chase" ? 4 : 3 },
  };
}

/**
 * The share of a card that should be jumps races at this venue.
 * Dedicated jumps venues (`track.jumps`) run their country's full NH share;
 * mixed venues (`track.jumpsMixed`) run a quarter of it.
 * @param track
 */
export function jumpRaceShareForTrack(track: Track): number {
  if (track.jumps) return jumpRacingShare(track.country);
  if (track.jumpsMixed) return jumpRacingShare(track.country) * 0.25;
  return 0;
}
