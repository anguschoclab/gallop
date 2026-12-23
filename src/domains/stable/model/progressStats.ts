/** The horse stats compared by the Stable seven-day progress overview. */
export const PROGRESS_STATS = ["speed", "stamina", "acceleration"] as const;
export type ProgressStat = (typeof PROGRESS_STATS)[number];
