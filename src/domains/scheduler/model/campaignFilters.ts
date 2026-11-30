/**
 * campaignFilters.ts — quick-filter definitions for the campaign scheduler.
 * Attention (undismissed flags), Auto (autoManaged), Manual (not autoManaged).
 */
import type { HorseCampaign } from "@/platform/game/types";

export type CampaignFilter = "attention" | "auto" | "manual";

export function campaignMatchesFilter(campaign: HorseCampaign, filter: CampaignFilter): boolean {
  switch (filter) {
    case "attention":
      return campaign.flags.some((f) => !f.dismissed);
    case "auto":
      return campaign.autoManaged;
    case "manual":
      return !campaign.autoManaged;
  }
}
