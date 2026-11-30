/**
 * crowdSize.ts — derived attendance estimate for a race.
 *
 * Pure function, no state, no RNG: base gate + purse draw + star power from the
 * entered horses' fan counts (capped per runner so one superstar can't sell out
 * the track alone) plus jockey fame.
 */

export const CROWD_BASE = 4_000;
export const CROWD_PURSE_RATE = 0.04;
export const CROWD_FAN_CAP = 100_000;
export const CROWD_FAN_RATE = 0.3;
export const CROWD_JOCKEY_FAME_RATE = 50;

export interface CrowdAttendee {
  fanCount?: number;
  jockeyFame?: number;
}

export function computeCrowdSize(purse: number, attendees: CrowdAttendee[]): number {
  let crowd = CROWD_BASE + (purse || 0) * CROWD_PURSE_RATE;
  for (const a of attendees) {
    crowd += Math.min(a.fanCount ?? 0, CROWD_FAN_CAP) * CROWD_FAN_RATE;
    crowd += (a.jockeyFame ?? 0) * CROWD_JOCKEY_FAME_RATE;
  }
  return Math.round(crowd / 100) * 100;
}

/**
 * Build the attendee list from a race's entries using the horse/jockey lookup
 * maps, then compute the crowd. Entries whose horse or jockey is missing from
 * the maps simply contribute nothing.
 * @param race
 * @param race.purse
 * @param race.entries
 * @param horseById
 * @param jockeyById
 */
export function crowdForRace(
  race: { purse?: number; entries?: { horseId: string; jockeyId?: string }[] },
  horseById: ReadonlyMap<string, { fanCount?: number }>,
  jockeyById: ReadonlyMap<string, { fame?: number }>,
): number {
  const attendees: CrowdAttendee[] = [];
  for (const e of race.entries ?? []) {
    const horse = horseById.get(e.horseId);
    const jockey = e.jockeyId ? jockeyById.get(e.jockeyId) : undefined;
    attendees.push({ fanCount: horse?.fanCount, jockeyFame: jockey?.fame });
  }
  return computeCrowdSize(race.purse ?? 0, attendees);
}
