/**
 * jumpsConstants.ts - Steeplechase / National Hunt (jumps racing) model constants
 *
 * Jumps races share the flat-race pipeline but add a discipline (hurdle or chase),
 * fences that runners can fall or pull up at, National Hunt distance bands, and a
 * per-country share describing how much of that country's racing is over jumps.
 */

import type { Rng } from "@/shared/common/rng";
import type { RaceClass } from "@/platform/game/types";
import type { TrackCondition } from "@/domains/race/simulation/types";

export type RaceDiscipline = "flat" | "hurdle" | "chase";

export type DnfReason = "fell" | "unseated" | "pulled_up" | "refused" | "brought_down";

export const JUMPS_DISCIPLINES: readonly RaceDiscipline[] = ["hurdle", "chase"];

export function isJumpsDiscipline(d: string | null | undefined): boolean {
  return d === "hurdle" || d === "chase";
}

export function isJumpsRace(race: { discipline?: string | null }): boolean {
  return isJumpsDiscipline(race.discipline);
}

/**
 * National Hunt trip bands. Hurdles/chases start at ~2 miles (3200m):
 * Two-Mile, Intermediate, Staying, Long, Marathon.
 */
export interface JumpsDistanceBand {
  key: string;
  label: string;
  min: number;
  max: number;
}

export const JUMPS_DISTANCE_BANDS: Record<string, JumpsDistanceBand> = {
  two_mile: { key: "two_mile", label: "Two-Mile", min: 3200, max: 3899 },
  intermediate: { key: "intermediate", label: "Intermediate", min: 3900, max: 4499 },
  staying: { key: "staying", label: "Staying", min: 4500, max: 5199 },
  long: { key: "long", label: "Long", min: 5200, max: 5899 },
  marathon: { key: "marathon", label: "Marathon", min: 5900, max: 7500 },
};

export const JUMPS_MIN_DISTANCE = JUMPS_DISTANCE_BANDS.two_mile.min;
export const JUMPS_MAX_DISTANCE = JUMPS_DISTANCE_BANDS.marathon.max;

export function jumpDistanceBand(distance: number): string | null {
  for (const band of Object.values(JUMPS_DISTANCE_BANDS)) {
    if (distance >= band.min && distance <= band.max) return band.key;
  }
  return null;
}

export function jumpDistanceBandLabel(distance: number): string | null {
  const key = jumpDistanceBand(distance);
  return key ? JUMPS_DISTANCE_BANDS[key].label : null;
}

/**
 * How much of a country's racing is over jumps (0-1). Used for jumper birth bias
 * and for the share of jumps races a region's calendar generates.
 * Accepts full country names, common codes, and RegionalSystem values.
 */
const JUMP_SHARE_BY_COUNTRY: Record<string, number> = {
  "great britain": 0.95,
  gb: 0.95,
  gbr: 0.95,
  uk: 0.95,
  "united kingdom": 0.95,
  england: 0.95,
  scotland: 0.95,
  wales: 0.95,
  ireland: 0.95,
  ire: 0.95,
  "republic of ireland": 0.95,
  france: 0.85,
  fra: 0.85,
  "czech republic": 0.5,
  czechia: 0.5,
  cze: 0.5,
  germany: 0.3,
  deu: 0.3,
  australia: 0.3,
  aus: 0.3,
  "new zealand": 0.25,
  nzl: 0.25,
  usa: 0.1,
  "united states": 0.1,
  "united states of america": 0.1,
  canada: 0.08,
  japan: 0.03,
  jpn: 0.03,
  italy: 0.15,
  belgium: 0.1,
  sweden: 0.05,
  norway: 0.02,
  denmark: 0.02,
  spain: 0.05,
  argentina: 0.02,
  brazil: 0.02,
  chile: 0.02,
  "hong kong": 0.0,
  singapore: 0.0,
  uae: 0.0,
  "saudi arabia": 0.0,
  turkey: 0.0,
  austria: 0.1,
  hungary: 0.2,
};

const JUMP_SHARE_BY_REGION: Record<string, number> = {
  europe: 0.4,
  australia: 0.25,
  north_america: 0.08,
  south_america: 0.02,
  asia: 0.03,
  japan: 0.03,
};

export function jumpRacingShare(countryOrRegion: string | null | undefined): number {
  if (!countryOrRegion) return 0.05;
  const key = countryOrRegion.trim().toLowerCase();
  if (key in JUMP_SHARE_BY_COUNTRY) return JUMP_SHARE_BY_COUNTRY[key];
  if (key in JUMP_SHARE_BY_REGION) return JUMP_SHARE_BY_REGION[key];
  return 0.05;
}

/**
 * Fence layout: hurdle races space obstacles wider (smaller hurdles, roughly one
 * every ~400m); chases pack more, bigger fences (roughly one every ~285m).
 */
const FENCE_SPACING: Record<"hurdle" | "chase", number> = {
  hurdle: 400,
  chase: 285,
};
const FIRST_FENCE_MIN = 250;
const RUN_IN_MIN = 150;

export function computeFencePositions(
  distance: number,
  format: "hurdle" | "chase",
  rng: Rng,
): number[] {
  const spacing = FENCE_SPACING[format];
  const usable = distance - RUN_IN_MIN - FIRST_FENCE_MIN;
  const count = Math.max(1, Math.floor(usable / spacing));
  const start = FIRST_FENCE_MIN + Math.round(rng.next() * 50);
  const positions: number[] = [];
  for (let i = 0; i < count; i++) {
    const jitter = Math.round((rng.next() - 0.5) * 40);
    const pos = Math.min(distance - RUN_IN_MIN, start + i * spacing + jitter);
    if (positions.length === 0 || pos > positions[positions.length - 1]) {
      positions.push(pos);
    }
  }
  return positions;
}

/**
 * Per-fence incident probabilities. Jumping stat scales the fall chance down
 * linearly from base at jumping=0 to ~25% of base at jumping=100.
 */
export const FENCE_FALL_BASE_RATE = 0.012;
export const FENCE_REFUSAL_BASE_RATE = 0.004;
export const PULLED_UP_BASE_RATE = 0.008;
/** Injury roll multiplier when a runner fell (vs the standard post-race base). */
export const FELL_INJURY_MULTIPLIER = 8;
export const UNSEATED_INJURY_MULTIPLIER = 6;

/**
 * Going → fall-risk multiplier for jumps races. U-shaped per NH research:
 * falls are lowest on good going and rise at both extremes — firm/"fast"
 * ground speeds horses into fences (more clipping falls) while soft/heavy
 * ground produces tired falls. Flat races see going only via TRACK_SPEED_MUL
 * and stamina drain; this table is the jumps-only delta on top of that.
 * (Grand National: failure-to-complete rises on ground "too soft or too
 * hard"; UK NH studies tie rainfall/going to chase fall risk.)
 */
export const JUMPS_GOING_FALL_MUL: Partial<Record<TrackCondition, number>> = {
  fast: 1.35,
  good: 1.0,
  yielding: 1.15,
  soft: 1.35,
  heavy: 1.6,
};

/** Chase distance (m) beyond which soft/heavy going further raises fall risk. */
export const JUMPS_LONG_CHASE_DISTANCE = 4000;

/**
 * Extra fall multiplier for long chases on soft/heavy going — tired falls in
 * long-distance chases on testing ground (Täby steeplechase study: OR 5.2 for
 * chases >4000m on soft-to-heavy).
 */
export const JUMPS_LONG_CHASE_SOFT_MUL = 1.5;

/**
 * Fall-risk multiplier for a jumps runner given the going, discipline, and
 * trip. Long chases on soft/heavy ground get the additional tired-fall term.
 * @param trackCondition - the going; undefined means unrated (multiplier 1)
 * @param discipline - hurdle or chase
 * @param distance - race distance in meters
 */
export function jumpsGoingFallMul(
  trackCondition: TrackCondition | undefined,
  discipline: "hurdle" | "chase",
  distance: number,
): number {
  const base = (trackCondition && JUMPS_GOING_FALL_MUL[trackCondition]) ?? 1;
  const softHeavy = trackCondition === "soft" || trackCondition === "heavy";
  return discipline === "chase" && distance > JUMPS_LONG_CHASE_DISTANCE && softHeavy
    ? base * JUMPS_LONG_CHASE_SOFT_MUL
    : base;
}

/**
 * Display labels for NH-style race names by flat class + discipline.
 * @param raceClass
 * @param discipline
 */
export function jumpRaceClassLabel(raceClass: RaceClass, discipline: RaceDiscipline): string {
  if (!isJumpsDiscipline(discipline)) {
    switch (raceClass) {
      case "Maiden":
        return "Maiden";
      case "Allowance":
        return "Allowance";
      case "Handicap":
        return "Handicap";
      case "Stakes":
        return "Stakes";
      case "Claiming":
        return "Claiming";
      default:
        return raceClass;
    }
  }
  const kind = discipline === "hurdle" ? "Hurdle" : "Chase";
  switch (raceClass) {
    case "Maiden":
    case "MaidenSpecialWeight":
    case "MaidenClaiming":
    case "MaidenOptionalClaiming":
    case "MaidenStakes":
      return discipline === "chase" ? "Beginners Chase" : "Maiden Hurdle";
    case "Allowance":
    case "OptionalClaiming":
      return kind;
    case "Handicap":
    case "StarterHandicap":
      return `Handicap ${kind}`;
    case "Stakes":
    case "Listed":
    case "Group":
    case "Graded":
      return kind;
    case "Claiming":
    case "StarterAllowance":
      return discipline === "chase" ? "Novices Chase" : `Novices ${kind}`;
    default:
      return kind;
  }
}
