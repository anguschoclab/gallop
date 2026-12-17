/**
 * useSaveGame.ts - Save on demand, and the save status the player sees.
 */

import { useCallback, useSyncExternalStore } from "react";
import { useGame, saveCoordinator } from "@/platform/game/store";
import { pickPersistedState } from "@/platform/game/store/persistedKeys";
import { saveToSlot } from "@/platform/persistence/storage/saveManager";
import {
  getSaveStatus,
  markSaved,
  markSaveFailed,
  markSaving,
  subscribeSaveStatus,
  type SaveStatus,
} from "@/platform/persistence/storage/saveStatus";

/**
 * Write the game now: the working copy the game reopens from, then the
 * Auto-Save slot. Rejects, with the status marked failed, if either write fails.
 */
export async function saveGameNow(): Promise<void> {
  const state = pickPersistedState(useGame.getState());
  markSaving();
  try {
    await saveCoordinator.enqueue(state);
    markSaved(state.day, "working");
  } catch (error) {
    markSaveFailed(error, "working");
    throw error;
  }
  try {
    await saveToSlot("autosave", "Auto-Save", state, true);
    markSaved(state.day, "slot");
  } catch (error) {
    markSaveFailed(error, "slot");
    throw error;
  }
}

const SERVER_STATUS: SaveStatus = { saving: false };

export function useSaveGame(): { status: SaveStatus; saveNow: () => Promise<void> } {
  const status = useSyncExternalStore(subscribeSaveStatus, getSaveStatus, () => SERVER_STATUS);
  const saveNow = useCallback(() => saveGameNow(), []);
  return { status, saveNow };
}
