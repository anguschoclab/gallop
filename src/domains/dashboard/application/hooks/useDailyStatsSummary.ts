import { useMemo } from "react";
import { useGame } from "@/platform/game/store";
import { snapshotHorse } from "@/domains/horse/simulation/dailyProgress";
import { isPlayerOwned } from "@/domains/horse/simulation/ownership";
import {
  dailyStatsSummary,
  dailySummaryTotals,
  type DailySummaryRow,
  type DailySummaryWindow,
} from "@/domains/dashboard/simulation/dailyStatsSummary";

export type DailySummarySort = "rating" | "change" | "name";

export interface DailySummaryViewRow extends DailySummaryRow {
  name: string;
  stats: { speed: number; stamina: number; acceleration: number };
}

/** Player horses' daily progress digest for the dashboard. */
export function useDailyStatsSummary(
  window: DailySummaryWindow,
  sort: DailySummarySort,
  autoOnly = false,
) {
  const horses = useGame((s) => s.horses);
  const progress = useGame((s) => s.horseDailyProgress);
  const day = useGame((s) => s.day);
  const journal = useGame((s) => s.strategyJournal);

  return useMemo(() => {
    const autoIds = new Set((journal ?? []).filter((e) => e.autoEntered).map((e) => e.horseId));
    const owned = Object.values(horses).filter(
      (h) =>
        h &&
        isPlayerOwned(h) &&
        h.lifecycleStatus !== "deceased" &&
        (!autoOnly || autoIds.has(h.id)),
    );
    const byId = new Map(owned.map((h) => [h.id, h]));
    const allHorses = Object.values(horses);
    const rows: DailySummaryViewRow[] = dailyStatsSummary(
      progress,
      owned.map((h) => h.id),
      day,
      window,
    ).map((r) => {
      const horse = byId.get(r.horseId)!;
      const current = autoOnly ? snapshotHorse(horse, day, allHorses) : undefined;
      const currentOvr = current?.ovr ?? r.latest?.ovr ?? 0;
      return {
        ...r,
        name: horse.name,
        stats: horse.stats,
        ...(autoOnly
          ? {
              latest: current,
              changes: {
                ...r.changes,
                ovr:
                  r.changes.ovr === undefined
                    ? undefined
                    : r.changes.ovr + currentOvr - (r.latest?.ovr ?? currentOvr),
                form:
                  r.changes.form === undefined
                    ? undefined
                    : r.changes.form + (current?.form ?? 0) - (r.latest?.form ?? 0),
                energy:
                  r.changes.energy === undefined
                    ? undefined
                    : r.changes.energy + (current?.energy ?? 0) - (r.latest?.energy ?? 0),
                price:
                  r.changes.price === undefined
                    ? undefined
                    : r.changes.price + (current?.price ?? 0) - (r.latest?.price ?? 0),
              },
            }
          : {}),
      };
    });

    rows.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "change") return (b.changes.price ?? 0) - (a.changes.price ?? 0);
      return (b.latest?.ovr ?? -1) - (a.latest?.ovr ?? -1);
    });

    return { rows, totals: dailySummaryTotals(rows), hasHistory: rows.some((r) => r.latest) };
  }, [horses, progress, day, window, sort, autoOnly, journal]);
}
