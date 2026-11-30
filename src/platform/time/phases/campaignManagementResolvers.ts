/**
 * campaignManagementResolvers.ts - Campaign-related management intent resolution
 *
 * Extracted from managementResolutionHelpers.ts for modularity.
 */

import type { PipelineContext } from "@/platform/time/pipeline";
import type {
  AnyIntent,
  CampaignSlotIntent,
  CampaignFlagDismissalIntent,
  CampaignCreationIntent,
  CampaignDeletionIntent,
  AutoManageToggleIntent,
} from "@/platform/resolver/intents";
import type {
  AnyImpact,
  CampaignSlotImpact,
  CampaignFlagDismissalImpact,
  CampaignCreationImpact,
  CampaignDeletionImpact,
  AutoManageToggleImpact,
  RaceWithdrawalImpact,
} from "@/platform/resolver/impacts";
import type { CampaignRaceSlot } from "@/domains/calendar/model/campaignTypes";
import type { Race } from "@/platform/game/types";
import { generateUUID } from "@/shared/uuid/uuid";

/**
 * Resolve a slot to the id of the race it points at: `raceId` when it exists in
 * the current race map, else `raceKey` via `race.graded.key`, else the raw
 * identifier so kept/dropped comparisons still line up.
 * @param slot
 * @param raceMap
 */
function slotRaceIdentity(slot: CampaignRaceSlot, raceMap: Map<string, Race>): string | undefined {
  if (slot.raceId && raceMap.has(slot.raceId)) return slot.raceId;
  if (slot.raceKey) {
    for (const r of raceMap.values()) {
      if (r.graded?.key === slot.raceKey) return r.id;
    }
  }
  return slot.raceId ?? slot.raceKey;
}

/**
 * Emit `race_withdrawal` impacts for the horse's entries in races targeted by
 * `previousSlots` but not by the replacement `slots`. The RacingHandler splices
 * the entry and refunds the fee.
 * @param intent
 * @param intent.id
 * @param intent.horseId
 * @param intent.previousSlots
 * @param intent.slots
 * @param context
 * @param impacts
 */
function emitCampaignWithdrawals(
  intent: {
    id: string;
    horseId: string;
    previousSlots?: CampaignRaceSlot[];
    slots?: CampaignRaceSlot[];
  },
  context: PipelineContext,
  impacts: AnyImpact[],
): void {
  const previous = intent.previousSlots;
  if (!previous?.length) return;
  const { newDay, dailyRng, raceMap } = context;

  const kept = new Set<string>();
  for (const s of intent.slots ?? []) {
    const id = slotRaceIdentity(s, raceMap);
    if (id) kept.add(id);
  }

  const withdrawn = new Set<string>();
  for (const slot of previous) {
    const raceId = slotRaceIdentity(slot, raceMap);
    if (!raceId || kept.has(raceId) || withdrawn.has(raceId)) continue;
    const race = raceMap.get(raceId);
    if (!race || race.resolved || race.cancelled) continue;
    if (!race.entries?.some((e) => e.horseId === intent.horseId)) continue;
    withdrawn.add(raceId);
    impacts.push({
      id: generateUUID(dailyRng),
      intentId: intent.id,
      day: newDay,
      phase: "managementResolution",
      logLevel: "always",
      type: "race_withdrawal",
      raceId,
      horseId: intent.horseId,
      refundAmount: race.entryFee ?? 0,
      reason: `Withdrawn after campaign change`,
    } as RaceWithdrawalImpact);
  }
}

export function resolveCampaignIntent(
  intent: AnyIntent,
  context: PipelineContext,
  impacts: AnyImpact[],
): boolean {
  const { newDay, dailyRng } = context;

  switch (intent.type) {
    case "campaign_slot": {
      const typedIntent = intent as CampaignSlotIntent;
      impacts.push({
        id: generateUUID(dailyRng),
        intentId: intent.id,
        day: newDay,
        phase: "managementResolution",
        logLevel: "always",
        type: "campaign_slot",
        horseId: typedIntent.horseId,
        slotIndex: typedIntent.slotIndex,
        slot: typedIntent.slot,
        reason: "Campaign slot updated",
      } as CampaignSlotImpact);
      return true;
    }

    case "campaign_flag_dismissal": {
      const typedIntent = intent as CampaignFlagDismissalIntent;
      impacts.push({
        id: generateUUID(dailyRng),
        intentId: intent.id,
        day: newDay,
        phase: "managementResolution",
        logLevel: "always",
        type: "campaign_flag_dismissal",
        horseId: typedIntent.horseId,
        flagIndex: typedIntent.flagIndex,
        reason: "Campaign flag dismissed",
      } as CampaignFlagDismissalImpact);
      return true;
    }

    case "campaign_creation": {
      const typedIntent = intent as CampaignCreationIntent;
      emitCampaignWithdrawals(typedIntent, context, impacts);
      impacts.push({
        id: generateUUID(dailyRng),
        intentId: intent.id,
        day: newDay,
        phase: "managementResolution",
        logLevel: "always",
        type: "campaign_creation",
        horseId: typedIntent.horseId,
        goalType: typedIntent.goalType,
        targetRaceKey: typedIntent.targetRaceKey,
        slots: typedIntent.slots,
        autoManaged: typedIntent.autoManaged,
        reason: "Campaign created",
      } as CampaignCreationImpact);
      return true;
    }

    case "campaign_deletion": {
      const typedIntent = intent as CampaignDeletionIntent;
      emitCampaignWithdrawals(typedIntent, context, impacts);
      impacts.push({
        id: generateUUID(dailyRng),
        intentId: intent.id,
        day: newDay,
        phase: "managementResolution",
        logLevel: "always",
        type: "campaign_deletion",
        horseId: typedIntent.horseId,
        reason: "Campaign deleted",
      } as CampaignDeletionImpact);
      return true;
    }

    case "auto_manage_toggle": {
      const typedIntent = intent as AutoManageToggleIntent;
      impacts.push({
        id: generateUUID(dailyRng),
        intentId: intent.id,
        day: newDay,
        phase: "managementResolution",
        logLevel: "always",
        type: "auto_manage_toggle",
        horseId: typedIntent.horseId,
        autoManaged: typedIntent.autoManaged,
        reason: "Auto-manage toggled",
      } as AutoManageToggleImpact);
      return true;
    }

    default:
      return false;
  }
}
