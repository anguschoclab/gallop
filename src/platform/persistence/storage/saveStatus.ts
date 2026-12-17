/**
 * saveStatus.ts - What the player can be told about saving: when the game was
 * last written to this device, and whether the last attempt failed.
 */

export interface SaveStatus {
  saving: boolean;
  /** Game day of the last successful save. */
  lastSavedDay?: number;
  /** Wall-clock time of the last successful save. */
  lastSavedAt?: number;
  /** Set while the most recent save attempt has failed and not been retried successfully. */
  error?: string;
  /** Which save failed: the working copy the game reopens from, or the Auto-Save slot. */
  errorSource?: SaveSource;
}

export type SaveSource = "working" | "slot";

let status: SaveStatus = { saving: false };
const listeners = new Set<() => void>();

export function getSaveStatus(): SaveStatus {
  return status;
}

export function subscribeSaveStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publish(next: SaveStatus): void {
  status = next;
  for (const listener of listeners) listener();
}

export function markSaving(): void {
  publish({ ...status, saving: true });
}

export function markSaved(day: number | undefined, source: SaveSource): void {
  // A success only clears a failure of the same kind of save.
  const { error, errorSource, ...rest } = status;
  const stillFailed = error !== undefined && errorSource !== source;
  publish({
    ...rest,
    saving: false,
    lastSavedAt: Date.now(),
    ...(day !== undefined ? { lastSavedDay: day } : {}),
    ...(stillFailed ? { error, ...(errorSource ? { errorSource } : {}) } : {}),
  });
}

export function markSaveFailed(error: unknown, source: SaveSource): void {
  publish({
    ...status,
    saving: false,
    error: error instanceof Error ? error.message : String(error),
    errorSource: source,
  });
}

export function _resetSaveStatus(): void {
  publish({ saving: false });
}
