import { useMemo } from "react";
import {
  LeaderboardControlsBar,
  LeaderboardEmpty,
  LeaderboardRow,
  LeaderboardShell,
} from "@/domains/leaderboard/ui/LeaderboardPrimitives";
import { useLeaderboardControls } from "@/domains/leaderboard/application/hooks/useLeaderboardControls";
import type { Jockey } from "@/domains/jockey/application/jockeyFacade";
import {
  getJockeyTier,
  JOCKEY_TIER_ORDER,
  JOCKEY_TIER_LABELS,
} from "@/domains/jockey/application/jockeyFacade";
import { ARCHETYPES } from "@/shared/data/jockeys";
import { Badge } from "@/shared/ui/badge";
import { Users } from "lucide-react";
import { getJockeyName } from "@/domains/jockey/model/jockeyPerson";

const SORT_OPTIONS = [
  { value: "wins", label: "Career Wins" },
  { value: "jumpsWins", label: "Jumps Wins" },
  { value: "fame", label: "Fame" },
  { value: "winRate", label: "Win Rate" },
  { value: "potential", label: "Potential" },
  { value: "tier", label: "Tier" },
  { value: "archetype", label: "Riding Style" },
  { value: "name", label: "Name A–Z" },
];

const ARCHETYPE_ORDER: Record<string, number> = Object.fromEntries(
  ARCHETYPES.map((a, i) => [a, i]),
);

const tierBadgeClass = (tier: string): string => {
  if (tier === "elite") return "bg-fame/20 text-fame";
  if (tier === "mid") return "bg-primary/20 text-primary";
  return "bg-muted text-muted-foreground";
};

const tierLabel = (tier: string): string => JOCKEY_TIER_LABELS[tier] ?? tier;

const SORT_FNS: Record<string, (a: Jockey, b: Jockey) => number> = {
  wins: (a, b) => b.careerWins - a.careerWins,
  jumpsWins: (a, b) => (b.jumpsWins ?? 0) - (a.jumpsWins ?? 0),
  fame: (a, b) => b.fame - a.fame,
  winRate: (a, b) => {
    const aRate = a.careerStarts > 0 ? a.careerWins / a.careerStarts : 0;
    const bRate = b.careerStarts > 0 ? b.careerWins / b.careerStarts : 0;
    return bRate - aRate;
  },
  potential: (a, b) => b.potential - a.potential,
  tier: (a, b) => {
    const aTier = getJockeyTier(a);
    const bTier = getJockeyTier(b);
    return (JOCKEY_TIER_ORDER[bTier] ?? 0) - (JOCKEY_TIER_ORDER[aTier] ?? 0);
  },
  archetype: (a, b) => (ARCHETYPE_ORDER[a.archetype] ?? 0) - (ARCHETYPE_ORDER[b.archetype] ?? 0),
  name: (a, b) => a.person.biography.displayName.localeCompare(b.person.biography.displayName),
};

interface JockeyStandingsTableProps {
  jockeys: Jockey[];
}

export function JockeyStandingsTable({ jockeys }: JockeyStandingsTableProps) {
  const { sortValue, setSortValue, processed } = useLeaderboardControls<Jockey>({
    items: jockeys,
    sortOptions: SORT_OPTIONS,
    sortFns: SORT_FNS,
    defaultSort: "wins",
  });

  const winRate = useMemo(
    () => (j: Jockey) =>
      j.careerStarts > 0 ? ((j.careerWins / j.careerStarts) * 100).toFixed(1) : "0.0",
    [],
  );

  if (jockeys.length === 0) {
    return <LeaderboardEmpty message="No jockeys in standings yet." />;
  }

  return (
    <LeaderboardShell title="Jockey Standings" icon={<Users className="h-4 w-4 text-primary" />}>
      <LeaderboardControlsBar
        sortOptions={SORT_OPTIONS}
        sortValue={sortValue}
        onSortChange={setSortValue}
      />
      {processed.map((jockey, index) => {
        const tier = getJockeyTier(jockey);
        const jumpsMeta =
          (jockey.jumpsStarts ?? 0) > 0
            ? ` · JMP ${jockey.jumpsWins ?? 0}W/${jockey.jumpsStarts}S`
            : "";
        return (
          <LeaderboardRow
            key={jockey.id}
            rank={index + 1}
            name={getJockeyName(jockey)}
            meta={`${jockey.careerWins}W / ${jockey.careerStarts}S · ${winRate(jockey)}% · ${jockey.archetype.replaceAll("_", " ").toUpperCase()}${jumpsMeta}`}
            badges={
              <>
                {jockey.traits.includes("jumps_specialist") && (
                  <Badge
                    variant="outline"
                    className="text-xs border-amber-500/40 text-amber-500"
                  >
                    Jumps
                  </Badge>
                )}
                <Badge variant="outline" className={`text-xs ${tierBadgeClass(tier)}`}>
                  {tierLabel(tier)}
                </Badge>
              </>
            }
            value={sortValue === "jumpsWins" ? (jockey.jumpsWins ?? 0) : jockey.careerWins}
            valueLabel="Wins"
          />
        );
      })}
    </LeaderboardShell>
  );
}
