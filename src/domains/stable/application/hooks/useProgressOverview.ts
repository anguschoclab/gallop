import { useMemo } from "react";
import { useGame } from "@/platform/game/store";
import { buildProgressOverview } from "@/domains/stable/simulation/progressOverview";

/** The player's active horses sorted into improving, stalled and declining. */
export function useProgressOverview() {
  const horses = useGame((s) => s.horses);
  const progress = useGame((s) => s.horseDailyProgress);
  const day = useGame((s) => s.day);
  return useMemo(
    () => buildProgressOverview(Object.values(horses), progress, day),
    [horses, progress, day],
  );
}
