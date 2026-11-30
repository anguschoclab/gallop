/**
 * tracks.ts - Track data and schedule management
 *
 * This file provides track data including track specifications (sections, surfaces,
 * dimensions), track schedule configuration for realistic race day patterns, and
 * lookup utilities for track data.
 *
 * Dependencies: ./types (Race), ./uuid (generateUUID), ./trackSchedulesData (TRACK_SCHEDULES), ./data/tracks.json (TRACK_DATA)
 * Related files: raceSchedule.ts (uses track schedules), raceGeneration/raceGen.ts (uses track data)
 */

import type { Race } from "@/platform/game/types";
import { TRACK_SCHEDULES } from "@/shared/data/trackSchedules";

export type TrackSection = {
  type: "straight" | "turn";
  length: number; // meters
  radius?: number; // meters (for turns)
  gradient?: number; // % slope (uphill/downhill)
  banking?: number; // degrees
  /** Bearing of the straight section in degrees (0=N, 90=E). Only for straights. */
  orientationDeg?: number;
  /** Bearing at the start of a turn in degrees. */
  entryOrientationDeg?: number;
  /** Bearing at the end of a turn in degrees. */
  exitOrientationDeg?: number;
};

export type CourseSpecification = {
  surface: "Turf" | "Dirt" | "Synthetic";
  name?: string; // e.g. "Main Track", "Inner Turf"
  circumference: number;
  straightLength: number; // home straight length
  width?: number; // meters
  sections: TrackSection[];
  /** Bearing of the home straight (finish-line straight) in degrees.
   *  Used by the orientation-population script to derive all section orientations for standard ovals.
   */
  homeStraightOrientationDeg?: number;
};

export type Track = {
  id: string;
  name: string;
  country: string;
  courses: CourseSpecification[];
  /** Dedicated National Hunt / jumps venue — cards are mostly hurdles and chases. */
  jumps?: boolean;
  /** Dual-purpose venue — cards mix a minority of jumps races with flat. */
  jumpsMixed?: boolean;
  elevation?: number; // altitude above sea level
  osmId?: string;
};

// Track schedule configuration for realistic race day patterns
export type TrackSchedule = {
  trackId: string;
  raceDays: number[]; // Day of week (0=Sunday, 6=Saturday)
  racesPerDay: [number, number]; // Min, max races per day
  meetStart?: number; // Day of year (1-365)
  meetEnd?: number; // Day of year (1-365)
  regionalSystem: "north_america" | "europe" | "australia" | "asia" | "south_america" | "japan";
};

import TRACK_DATA from "./tracks.json";

// All tracks with their UUIDs
export const TRACKS: Track[] = TRACK_DATA as Track[];

// Lookup maps
export const TRACK_BY_NAME: Record<string, Track> = Object.fromEntries(
  TRACKS.map((t) => [t.name, t]),
);

export const TRACK_BY_ID: Record<string, Track> = Object.fromEntries(TRACKS.map((t) => [t.id, t]));

// Helper functions
/**
 * Get track by name.
 *
 * @param name - Track name
 * @returns Track or undefined if not found
 */
export function getTrackByName(name: string): Track | undefined {
  return TRACK_BY_NAME[name];
}

/**
 * Get track by ID.
 *
 * @param id - Track ID
 * @returns Track or undefined if not found
 */
export function getTrackById(id: string): Track | undefined {
  return TRACK_BY_ID[id];
}

/**
 * Get country by track name.
 *
 * @param name - Track name
 * @returns Country code or "Other" if track not found
 */
export function getCountryByTrackName(name: string): string {
  const track = getTrackByName(name);
  return track?.country || "Other";
}

/**
 * Returns the specific course specification for a track and surface.
 *
 * @param trackId - Track ID
 * @param surface - Surface type
 * @returns Course specification or undefined if not found
 */
export function getCourseSpec(
  trackId: string,
  surface: "Turf" | "Dirt" | "Synthetic",
): CourseSpecification | undefined {
  const track = getTrackById(trackId);
  return track?.courses.find((c) => c.surface === surface);
}

/**
 * Helper to get the correct course specification for a given race.
 *
 * @param race - Race object
 * @returns Course specification or undefined if not found
 */
export function getCourseForRace(
  race: Pick<Race, "trackId" | "graded" | "surface">,
): CourseSpecification | undefined {
  const trackId = race.trackId || race.graded?.trackId;
  const surface = race.surface || race.graded?.surface;
  if (!trackId || !surface) return undefined;
  return getCourseSpec(trackId, surface);
}

export { TRACK_SCHEDULES };
