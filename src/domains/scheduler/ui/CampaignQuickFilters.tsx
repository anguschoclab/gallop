/**
 * CampaignQuickFilters — one-tap chip filters above the campaign list.
 * Attention (undismissed flags), Auto (autoManaged), Manual (not autoManaged),
 * plus Reset while a filter is active. Mirrors RaceQuickFilters.
 */
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { cn } from "@/shared/lib/cn";
import { Flag, Zap, Hand, RotateCcw } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { CampaignFilter } from "@/domains/scheduler/model/campaignFilters";

export type { CampaignFilter } from "@/domains/scheduler/model/campaignFilters";

interface CampaignQuickFiltersProps {
  filter: CampaignFilter | null;
  onChange: (filter: CampaignFilter | null) => void;
  matchCount: number;
}

const CHIPS: { key: CampaignFilter; label: string; icon: LucideIcon }[] = [
  { key: "attention", label: "Attention", icon: Flag },
  { key: "auto", label: "Auto", icon: Zap },
  { key: "manual", label: "Manual", icon: Hand },
];

export function CampaignQuickFilters({ filter, onChange, matchCount }: CampaignQuickFiltersProps) {
  return (
    <div className="flex items-center gap-2 p-2 border border-white/5 bg-slate-900/40 flex-wrap">
      <div className="flex items-center gap-2 pr-2 border-r border-white/5">
        <span className="text-[10px] font-mono uppercase tracking-wide text-foreground/40">
          Quick Filters
        </span>
        <Badge
          variant="outline"
          className="h-5 px-1.5 text-[9px] font-mono tabular-nums border-primary/30 text-primary/30"
        >
          {matchCount}
        </Badge>
      </div>

      {CHIPS.map((chip) => {
        const Icon = chip.icon;
        const active = filter === chip.key;
        return (
          <Button
            key={chip.key}
            size="sm"
            variant="ghost"
            onClick={() => onChange(active ? null : chip.key)}
            className={cn(
              "h-7 px-2.5 gap-1.5 text-[10px] font-black uppercase tracking-wider rounded-none transition-colors",
              active
                ? "bg-primary text-slate-950 hover:bg-primary hover:text-slate-950"
                : "text-foreground/60 hover:text-primary hover:bg-primary/10",
            )}
          >
            <Icon className="h-3 w-3" />
            {chip.label}
          </Button>
        );
      })}

      {filter !== null && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onChange(null)}
          className="h-7 px-2 gap-1 text-[10px] font-mono uppercase tracking-wide text-foreground/40 hover:text-destructive ml-auto"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </Button>
      )}
    </div>
  );
}
