/**
 * phases/dailySnapshotPhase.ts - End-of-day player snapshot phase
 *
 * Runs LAST in the pipeline (order 204, after impact application and exchange
 * settlement) so that end-of-day cash balances, post-trade ownership and the
 * day's race results are all captured. Records per-horse daily progress
 * snapshots for the player (`horseDailyProgress`) and fills pending Strategy
 * Journal outcomes from the day's race history (`strategyJournal`).
 *
 * Dependencies: ../pipeline (PipelineContext, PipelinePhase), @/core/horse/dailyProgress (recordDailyProgress), @/core/tactics/strategyJournal (fillJournalOutcomes), @/constants (PHASE_ORDER_DAILY_SNAPSHOT)
 * Related files: src/core/time/phases/cashPressureHistoryPhase.ts (NPC-side daily snapshot), phases/index.ts (registers phase)
 */

import type { PipelineContext, PipelinePhase } from "@/platform/time/pipeline";
import { recordDailyProgress } from "@/domains/horse/simulation/dailyProgress";
import type { Horse } from "@/domains/horse/simulation/types";
import { playerSyndicateValue } from "@/domains/stable/simulation/portfolio";
import {
  appendSyndicateValueSnapshots,
  playerSyndicateSnapshots,
} from "@/domains/breeding/simulation/syndicateLedger";
import { fillJournalOutcomes } from "@/domains/tactics/simulation/strategyJournal";
import { recordRankingsHistory } from "@/domains/market/simulation/rankingsHistory";
import { recordStableRankingsHistory } from "@/domains/stable/simulation/stableRankings";
import { recordTrainingForecasts } from "@/domains/training/simulation/trainingForecastLog";
import { resolveHorsePlan } from "@/domains/training/model/trainingPlan";
import { lastWorkoutDays } from "@/domains/training/simulation/workoutLedger";
import { getAvailableTrainingTypes } from "@/domains/facilities/simulation";
import { isPlayerOwned } from "@/domains/horse/simulation/ownership";
import { PHASE_ORDER_DAILY_SNAPSHOT } from "@/platform/time/pipelineConstants";

/**
 * Phase: Daily Snapshot
 * Captures end-of-day player-horse progress and fills journal outcomes.
 */
export const dailySnapshotPhase: PipelinePhase = {
  name: "dailySnapshot",
  order: PHASE_ORDER_DAILY_SNAPSHOT,
  execute: (context: PipelineContext): PipelineContext => {
    const { state, newDay } = context;
    const allHorses = Object.values(state.horses ?? {}) as Horse[];
    const horseDailyProgress = recordDailyProgress(state.horseDailyProgress, allHorses, newDay, {
      cash: state.cash ?? 0,
      syndicateValue: playerSyndicateValue(state.syndicates),
    });
    const strategyJournal = fillJournalOutcomes(
      state.strategyJournal,
      state.horses,
      state.cash,
      newDay,
      state.races,
    );
    const rankingsHistory = recordRankingsHistory(state.rankingsHistory, allHorses, newDay);
    const stableRankingsHistory = recordStableRankingsHistory(state.stableRankingsHistory, {
      horses: allHorses,
      npcStables: state.npcStables ?? [],
      playerReputationScore: state.reputation?.score ?? 0,
      playerCash: state.cash ?? 0,
      playerProfile: state.playerProfile,
      day: newDay,
    });
    const syndicateValueSnapshots = appendSyndicateValueSnapshots(
      state.syndicateValueSnapshots,
      playerSyndicateSnapshots(state.syndicates, newDay),
    );
    // Seven-day Training Plan projections, settled against real stats.
    const gameplay = state.userSettings?.gameplay;
    const trainingPlan = gameplay?.trainingPlan;
    const planOn = trainingPlan?.enabled === true;
    const everyHorseTrains = planOn || gameplay?.autoEnterRaces === true;
    const autoCampaignHorseIds = new Set(
      (state.campaigns ?? []).filter((c) => c.autoManaged).map((c) => c.horseId as string),
    );
    const trainedHorseIds = new Set(
      allHorses
        .filter((h) => isPlayerOwned(h) && (everyHorseTrains || autoCampaignHorseIds.has(h.id)))
        .map((h) => h.id as string),
    );
    const trainingForecasts = recordTrainingForecasts(state.trainingForecasts, {
      horses: allHorses,
      races: Object.values(state.races ?? {}),
      day: newDay,
      cash: state.cash ?? 0,
      trainedHorseIds,
      ...(planOn ? { planFor: (horseId: string) => resolveHorsePlan(trainingPlan, horseId) } : {}),
      lastWorkoutDay: lastWorkoutDays(state.transactions ?? [], newDay + 1, 30),
      availableTypes: state.facilities ? getAvailableTrainingTypes(state.facilities) : [],
      pregnantDamIds: new Set(
        (state.pregnancies ?? []).filter((p) => !p.resolved).map((p) => p.damId as string),
      ),
      dailyCap: gameplay?.trainingBudget?.dailyCap ?? null,
    });
    return {
      ...context,
      state: {
        ...state,
        trainingForecasts,
        horseDailyProgress,
        strategyJournal,
        rankingsHistory,
        stableRankingsHistory,
        syndicateValueSnapshots,
      },
    };
  },
};
