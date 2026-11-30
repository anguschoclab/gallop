/**
 * handlers/SystemHandler.ts - System impact handler
 *
 * This file handles system-related impacts including horse creation/deletion, logging,
 * pace sampling, campaign slots/flags, auto-manage toggle, claim resolution,
 * reputation changes, transactions, news items, hall of fame induction, and season history.
 *
 * Dependencies: immer (WritableDraft), @/game/types (GameState), ../impacts (AnyImpact), ./types (ImpactHandler), @/core/reputation (getReputationTier, createReputationEvent), @/core/transactions (createTransaction)
 * Related files: ../resolver.ts (uses handler), ../impacts/miscImpacts.ts (provides impact types)
 */

import type { ReputationImpact } from "@/platform/resolver/impacts";
import type { ImpactHandlerFunction } from "@/platform/resolver/handlers/types";
import { BaseHandler } from "@/platform/resolver/handlers/BaseHandler";
import type {
  HallOfFameInductionImpact,
  SeasonHistoryImpact,
} from "@/platform/resolver/impacts/horseImpacts";
import type {
  CampaignSlotImpact,
  CampaignFlagImpact,
  CampaignCreationImpact,
  CampaignDeletionImpact,
  AutoManageToggleImpact,
} from "@/platform/resolver/impacts/campaignImpacts";
import type {
  LogImpact,
  NewsImpact,
  TrackRecordImpact,
  NameReservationImpact,
  TrainerStatsImpact,
  NarrativeArcUpdateImpact,
} from "@/platform/resolver/impacts/miscImpacts";
import type {
  PaceSampleImpact,
  InsurancePurchaseImpact,
  InsuranceCancelImpact,
  InsurancePayoutImpact,
  StewardsInquiryImpact,
  StewardsResolutionImpact,
} from "@/platform/resolver/impacts/raceImpacts";
import { distanceBucket } from "@/domains/race/simulation/beyer";
import { getReputationTier, createReputationEvent } from "@/domains/reputation/simulation";
import { addReservedName } from "@/domains/horse/simulation/naming/reservedNames";
import { trackRecordKey } from "@/domains/history/model/historyTypes";
import type { InquiryType, InquiryOutcome } from "@/domains/stewards/model/stewardTypes";
import type { WritableDraft } from "immer";
import type { GameState } from "@/platform/game/types";

/**
 * Stamp a stewards outcome/type onto the accused horse's raceHistory entry for
 * the given race — the durable record that survives race pruning and backs the
 * stewards column on results surfaces.
 * @param draft
 * @param raceId
 * @param horseId
 * @param type
 * @param outcome
 */
function stampStewardsOnHistory(
  draft: WritableDraft<GameState>,
  raceId: string,
  horseId: string,
  type: InquiryType,
  outcome?: InquiryOutcome,
): void {
  const horse = draft.horses?.[horseId];
  const entry = horse?.raceHistory?.find((e) => e.raceId === raceId);
  if (!entry) return;
  entry.stewardsType = type;
  if (outcome !== undefined) entry.stewardsOutcome = outcome;
}

const IMPACT_HANDLERS: Record<string, ImpactHandlerFunction> = {
  log: (draft, impact) => {
    const { text } = impact as LogImpact;
    draft.log = [{ day: impact.day, text }, ...draft.log].slice(0, 500);
  },

  pace_sample: (draft, impact) => {
    const { distance, time } = impact as PaceSampleImpact;
    if (!draft.paceSamples) {
      draft.paceSamples = {};
    }
    const bucket = distanceBucket(distance);
    if (!draft.paceSamples[bucket]) {
      draft.paceSamples[bucket] = [];
    }
    draft.paceSamples[bucket].push(time);
  },

  campaign_slot: (draft, impact, lookupMaps) => {
    const { horseId, slotIndex, slot } = impact as CampaignSlotImpact;
    const campaignMap =
      lookupMaps?.campaignMap || new Map(draft.campaigns?.map((c) => [c.horseId, c]) || []);
    const campaign = campaignMap.get(horseId);
    if (campaign) {
      campaign.slots[slotIndex] = { ...campaign.slots[slotIndex], ...slot };
    }
  },

  campaign_flag: (draft, impact, lookupMaps) => {
    const { horseId, flag } = impact as CampaignFlagImpact;
    const campaignMap =
      lookupMaps?.campaignMap || new Map(draft.campaigns?.map((c) => [c.horseId, c]) || []);
    const campaign = campaignMap.get(horseId);
    if (campaign) {
      campaign.flags.push(flag);
    }
  },

  campaign_flag_dismissal: (draft, impact, lookupMaps) => {
    // The store (campaignSlice.dismissCampaignFlag) already removes the flag
    // from state immediately for UI responsiveness. The resolver handler is
    // a no-op to avoid removing a different flag at the now-stale index.
    // The impact is still logged for audit trail purposes.
    void draft;
    void impact;
    void lookupMaps;
  },

  campaign_creation: (draft, impact, lookupMaps) => {
    const { horseId, goalType, targetRaceKey, slots, autoManaged } =
      impact as CampaignCreationImpact;
    if (!draft.campaigns) draft.campaigns = [];
    const campaignMap =
      lookupMaps?.campaignMap || new Map(draft.campaigns?.map((c) => [c.horseId, c]) || []);
    const existing = campaignMap.get(horseId);

    if (existing) {
      existing.goalType = goalType;
      existing.targetRaceKey = targetRaceKey;
      if (slots !== undefined) existing.slots = slots;
      if (autoManaged !== undefined) existing.autoManaged = autoManaged;
      existing.lastReviewedDay = impact.day;
    } else {
      const newCampaign = {
        horseId,
        goalType,
        targetRaceKey,
        slots: slots ?? [],
        flags: [],
        autoManaged: autoManaged ?? false,
        confirmedAptitudes: {
          surfaceStarts: { Turf: 0, Dirt: 0, Synthetic: 0 },
          distanceBandStarts: { sprint: 0, mile: 0, intermediate: 0, staying: 0 },
        },
        createdDay: impact.day,
        lastReviewedDay: impact.day,
      };
      draft.campaigns.push(newCampaign);
      if (lookupMaps) lookupMaps.campaignMap.set(horseId, newCampaign);
    }
  },

  campaign_deletion: (draft, impact, lookupMaps) => {
    const { horseId } = impact as CampaignDeletionImpact;
    if (draft.campaigns) {
      const index = draft.campaigns.findIndex((c) => c.horseId === horseId);
      if (index !== -1) {
        draft.campaigns.splice(index, 1);
        const campaignMap =
          lookupMaps?.campaignMap || new Map(draft.campaigns?.map((c) => [c.horseId, c]) || []);
        campaignMap.delete(horseId);
        if (lookupMaps) lookupMaps.campaignMap.delete(horseId);
      }
    }
  },

  auto_manage_toggle: (draft, impact, lookupMaps) => {
    const { horseId, autoManaged } = impact as AutoManageToggleImpact;
    const campaignMap =
      lookupMaps?.campaignMap || new Map(draft.campaigns?.map((c) => [c.horseId, c]) || []);
    const campaign = campaignMap.get(horseId);
    if (campaign) {
      campaign.autoManaged = autoManaged;
    }
  },

  reputation_change: (draft, impact) => {
    const repImpact = impact as ReputationImpact;
    const { delta, reason, source, metadata } = repImpact;
    if (draft.reputation) {
      const newEvent = createReputationEvent(source, delta, reason, impact.day, metadata);
      if (!draft.reputation.events) draft.reputation.events = [];
      draft.reputation.events.push(newEvent);
      draft.reputation.score = (draft.reputation.score ?? 0) + delta;
      draft.reputation.tier = getReputationTier(draft.reputation.score);
      if (source === "race_win") {
        draft.reputation.totalWins += 1;
      }
    }
  },

  news_item: (draft, impact) => {
    const { newsItem } = impact as NewsImpact;
    if (!draft.news) draft.news = [];
    draft.news = [newsItem, ...draft.news].slice(0, 500);
  },

  narrative_arc_update: (draft, impact) => {
    const { arcState } = impact as NarrativeArcUpdateImpact;
    if (!arcState) return;
    if (!draft.narrativeArcs) draft.narrativeArcs = {};
    draft.narrativeArcs[arcState.horseId] = arcState;
  },

  hall_of_fame_induction: (draft, impact) => {
    const { entry } = impact as HallOfFameInductionImpact;
    if (!draft.hallOfFame) draft.hallOfFame = [];
    // Prevent duplicates using Set for O(1) lookup
    const existingIds = new Set(draft.hallOfFame.map((e) => e.horseId));
    if (!existingIds.has(entry.horseId)) {
      draft.hallOfFame.push(entry);
    }
  },

  season_history_record: (draft, impact) => {
    const { record } = impact as SeasonHistoryImpact;
    if (!draft.seasonRecords) draft.seasonRecords = [];
    draft.seasonRecords.push(record);
  },

  track_record: (draft, impact) => {
    const { record } = impact as TrackRecordImpact;
    if (!draft.trackRecords) draft.trackRecords = {};
    const kind = record.categoryKind ?? "overall";
    if (kind === "overall") {
      // Drop the legacy un-suffixed key so a track/distance shows one overall record.
      delete draft.trackRecords[`${record.trackId}_${record.surface}_${record.distance}`];
    }
    draft.trackRecords[trackRecordKey(record)] = record;
  },

  name_reservation: (draft, impact) => {
    const { name, deceasedOnDay } = impact as NameReservationImpact;
    // Add to reserved names list (25-year reservation)
    draft.reservedHorseNames = addReservedName(name, deceasedOnDay, draft.reservedHorseNames || []);
    // Remove from active used names
    const lower = name.toLowerCase();
    draft.usedHorseNames = draft.usedHorseNames.filter((n) => n !== lower);
  },

  trainer_stats: (draft, impact) => {
    const { staffId, raceRecord, fameDelta, specialty } = impact as TrainerStatsImpact;

    // Find the staff member in hiredStaff
    const staffIndex = draft.hiredStaff?.findIndex((s) => s.id === staffId);
    if (staffIndex !== undefined && staffIndex >= 0) {
      const staff = draft.hiredStaff![staffIndex];

      // Initialize race record if not exists
      if (!staff.raceRecord) {
        staff.raceRecord = { wins: 0, places: 0, shows: 0, starts: 0 };
      }

      // Update race record
      staff.raceRecord.wins += raceRecord.wins;
      staff.raceRecord.places += raceRecord.places;
      staff.raceRecord.shows += raceRecord.shows;
      staff.raceRecord.starts += raceRecord.starts;

      // Update fame (cap at 0-100)
      staff.fame = Math.max(0, Math.min(100, (staff.fame || 0) + fameDelta));

      // Track specialty wins if applicable
      if (specialty && raceRecord.wins > 0) {
        if (!staff.specialties) staff.specialties = [];
        if (!staff.specialtyWins) staff.specialtyWins = {};

        // Add specialty if not already present
        if (!staff.specialties.includes(specialty)) {
          staff.specialties.push(specialty);
        }

        // Increment specialty win count
        staff.specialtyWins[specialty] = (staff.specialtyWins[specialty] || 0) + raceRecord.wins;
      }
    }
  },

  insurance_purchase: (draft, impact, lookupMaps) => {
    const { horseId, policy } = impact as InsurancePurchaseImpact;
    const horse = lookupMaps?.horseMap.get(horseId) || draft.horses[horseId];
    if (horse) {
      horse.insurancePolicy = policy;
    }
  },

  insurance_cancel: (draft, impact, lookupMaps) => {
    const { horseId } = impact as InsuranceCancelImpact;
    const horse = lookupMaps?.horseMap.get(horseId) || draft.horses[horseId];
    if (horse) {
      horse.insurancePolicy = undefined;
    }
  },

  insurance_payout: (draft, impact) => {
    const { amount, entityId } = impact as InsurancePayoutImpact;
    if (entityId && entityId !== "player") {
      const npcStable = draft.npcStables?.find((s) => s.id === entityId);
      if (npcStable) {
        npcStable.cash += amount;
      }
    } else {
      draft.cash += amount;
    }
  },

  stewards_inquiry: (draft, impact, lookupMaps) => {
    const { inquiry } = impact as StewardsInquiryImpact;
    if (!draft.stewardsInquiries) draft.stewardsInquiries = [];
    draft.stewardsInquiries.push(inquiry);
    // Also attach to the race
    const race = lookupMaps?.raceMap?.get(inquiry.raceId) || draft.races[inquiry.raceId];
    if (race) {
      if (!race.inquiries) race.inquiries = [];
      race.inquiries.push(inquiry);
    }
    // Durable stamp on the accused horse's race record
    stampStewardsOnHistory(
      draft,
      inquiry.raceId,
      inquiry.accusedHorseId,
      inquiry.type,
      inquiry.outcome,
    );
  },

  stewards_resolution: (draft, impact, lookupMaps) => {
    const { inquiryId, outcome, fineAmount, suspensionDays } = impact as StewardsResolutionImpact;
    const inquiry = draft.stewardsInquiries?.find((i) => i.id === inquiryId);
    if (inquiry) {
      inquiry.status = "resolved";
      inquiry.outcome = outcome;
      inquiry.fineAmount = fineAmount;
      inquiry.suspensionDays = suspensionDays;
      inquiry.resolvedDay = draft.day;

      // Apply jockey suspension if any
      if (suspensionDays && inquiry.accusedJockeyId) {
        const jockey = draft.jockeys?.find((j) => j.id === inquiry.accusedJockeyId);
        if (jockey) {
          jockey.suspendedUntil = draft.day + suspensionDays;
        }
      }

      // Re-stamp the final outcome on the accused horse's race record
      stampStewardsOnHistory(draft, inquiry.raceId, inquiry.accusedHorseId, inquiry.type, outcome);
    }
  },
};

export class SystemHandler extends BaseHandler {
  protected get handlers() {
    return IMPACT_HANDLERS;
  }
}
