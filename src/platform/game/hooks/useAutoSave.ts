/**
 * useAutoSave.ts - Hook for periodic automatic game saves
 */

import { useEffect, useRef, useState } from "react";
import { useGame } from "@/platform/game/store";
import { saveToSlot } from "@/platform/persistence/storage/saveManager";
import { markSaved, markSaveFailed } from "@/platform/persistence/storage/saveStatus";
import type { GameState } from "@/platform/game/types";

const AUTO_SAVE_EVERY_DAYS = 1;

/**
 * Writes the Auto-Save slot each time the game finishes a new day, however
 * many days an advance covered. A save that fails, or that falls while days are
 * still being played, is tried again as soon as the day or the advance changes.
 */
export function useAutoSave() {
  const day = useGame((s) => s.day);
  const executionStatus = useGame((s) => s.execution?.status);
  const lastSavedDay = useRef<number>(day);
  const pending = useRef(false);
  const inFlight = useRef(false);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [retry, setRetry] = useState(0);
  useEffect(() => () => clearTimeout(retryTimer.current), []);

  useEffect(() => {
    const week = (d: number) => Math.floor(d / AUTO_SAVE_EVERY_DAYS);
    const due = day > 1 && day !== lastSavedDay.current && week(day) > week(lastSavedDay.current);
    if (!due && !pending.current) return;

    // Committed-state only: skip while an engine command is in flight so the
    // slot records a settled revision. `pending` brings us back afterwards.
    const status = useGame.getState().execution?.status;
    if (status === "running" || status === "cancelling") {
      pending.current = true;
      return;
    }

    if (inFlight.current) {
      pending.current = true;
      return;
    }
    clearTimeout(retryTimer.current);
    retryTimer.current = undefined;
    const triggerSave = async () => {
      inFlight.current = true;
      pending.current = false;
      const state = useGame.getState() as unknown as GameState;
      try {
        await saveToSlot("autosave", "Auto-Save", state, true);
        lastSavedDay.current = state.day;
        markSaved(state.day, "slot");
      } catch (error) {
        pending.current = true;
        console.error("[Auto-Save] Failed to save game:", error);
        markSaveFailed(error, "slot");
        retryTimer.current = setTimeout(() => setRetry((n) => n + 1), 5000);
      } finally {
        inFlight.current = false;
        if (useGame.getState().day !== lastSavedDay.current && retryTimer.current === undefined)
          setRetry((n) => n + 1);
      }
    };

    triggerSave();
  }, [day, executionStatus, retry]);
}
