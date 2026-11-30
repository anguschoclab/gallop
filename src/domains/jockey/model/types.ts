/**
 * jockey/types.ts - Jockey types
 *
 * This file provides types for jockeys including archetypes, stats, traits,
 * silk patterns, and jockey details.
 *
 * Dependencies: None
 * Related files: proceduralNaming.ts (provides name generation)
 */

export type JockeyArchetype = "front_runner" | "closer" | "clinical" | "finisher" | "versatile";

export type JockeyTier = "elite" | "mid" | "budget";

export type JockeyStats = {
  pacing: number;
  positioning: number;
  vigor: number;
  gateSkill: number;
  temperament: number;
};

export type JockeyTrait =
  // Track & geometry
  | "bullring_expert"
  | "hill_specialist"
  | "long_straight_pro"
  | "gate_master"
  // Surface & weather
  | "turf_specialist"
  | "dirt_specialist"
  | "mud_master"
  // Distance & pace
  | "sprint_specialist"
  | "staying_specialist"
  | "pace_presser"
  // Temperament & big-match
  | "big_match_temperament"
  | "veteran_poise"
  | "closer_instinct"
  // Jumps
  | "jumps_specialist";

export type JockeySilkPattern =
  "solid" | "stripes" | "halves" | "quarters" | "chevron" | "diamond" | "star" | "sash" | "hoops";

export type JockeySilk = {
  pattern: JockeySilkPattern;
  primary: string;
  secondary: string;
  cap: string;
};

export type Jockey = {
  id: import("@/shared/types/branded").JockeyId;
  person: import("@/domains/person/model/types").PersonIdentity;
  /** @deprecated Legacy test-fixture field. Prefer `person.biography.displayName`. */
  name?: string;
  /** @deprecated Legacy test-fixture field. Prefer `getJockeyAge(day, jockey)`. */
  age?: number;
  archetype: JockeyArchetype;
  tier?: JockeyTier;
  stats: JockeyStats;
  potential: number;
  traits: JockeyTrait[];
  silk: JockeySilk;
  stableId?: import("@/shared/types/branded").StableId;
  contractUntil?: number;
  careerStarts: number;
  careerWins: number;
  /** Starts over jumps (hurdle/chase). */
  jumpsStarts?: number;
  /** Wins over jumps (hurdle/chase). */
  jumpsWins?: number;
  fame: number;
  ridingFee: number;
  lastRaceDay?: number;

  // Imperial Expansion: Relationships & Affinity
  affinityMap: Record<string, number>; // horseId -> XP (The Hand)
  stableAffinity: number; // 0-100, baseline bonus for any horse in the same stable (Retainers)
  isApprentice: boolean; // Academy talent
  loyalty: number; // 0-100, resistance to poaching

  // Apprentice progression tracking
  apprenticeProgression?: import("@/domains/apprentice/model/apprenticeTypes").ApprenticeProgression;
  // Jockey suspension (stewards inquiry outcome)
  suspendedUntil?: number;

  // Trait progression system
  traitProgression?: {
    xp: Partial<Record<JockeyTrait, number>>; // traitKey → XP points
    unlockedAt: Partial<Record<JockeyTrait, number>>; // traitKey → game day unlocked
  };
};
