import { useMemo } from "react";
import { useGameWithShallow } from "@/platform/game/store";
import { isPlayerOwned } from "@/domains/horse/simulation/ownership";
import { getAvailableTrainingTypes } from "@/domains/facilities/simulation";
import { buildTrainingBudgetView } from "@/domains/training/simulation/trainingBudgetView";
import { buildTrainingSpendSummary } from "@/domains/financial/simulation/trainingSpend";

/** Read-only affordability estimate; select stored references before deriving collections. */
export function useTrainingBudgetDashboard() {
  const state = useGameWithShallow((s) => ({
    horses: s.horses,
    races: s.races,
    transactions: s.transactions,
    day: s.day,
    cash: s.cash,
    facilities: s.facilities,
    pregnancies: s.pregnancies,
    settings: s.userSettings,
    campaigns: s.campaigns,
  }));
  return useMemo(() => {
    const plan = state.settings?.gameplay?.trainingPlan;
    const cap = state.settings?.gameplay?.trainingBudget?.dailyCap ?? null;
    const campaigns = new Set(
      (state.campaigns ?? []).filter((c) => c.autoManaged).map((c) => c.horseId),
    );
    const horses = Object.values(state.horses).filter(
      (h) =>
        isPlayerOwned(h) &&
        (plan?.enabled || state.settings?.gameplay?.autoEnterRaces || campaigns.has(h.id)),
    );
    return {
      day: state.day,
      cash: state.cash,
      spend: buildTrainingSpendSummary(state.transactions ?? [], state.day, state.cash),
      view: buildTrainingBudgetView({
        horses,
        races: Object.values(state.races ?? {}),
        transactions: state.transactions ?? [],
        settings: plan,
        day: state.day,
        cash: state.cash,
        dailyCap: cap,
        availableTypes: state.facilities ? getAvailableTrainingTypes(state.facilities) : [],
        pregnantDamIds: new Set(
          (state.pregnancies ?? []).filter((p) => !p.resolved).map((p) => p.damId),
        ),
      }),
    };
  }, [state]);
}
