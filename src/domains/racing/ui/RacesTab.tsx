import { useGame, useGameWithShallow } from "@/platform/game/store";
import type { GameState } from "@/platform/game/types";
import { useRaces, useHorses } from "@/platform/game/hooks/useCoreState";
import { RaceEntry } from "@/domains/race/ui/RaceEntry";
import { RaceFilterPanel } from "@/domains/race/ui/RaceFilterPanel";
import { RaceFeed } from "@/domains/race/ui/RaceFeed";
import { RaceQuickFilters } from "@/domains/race/ui/RaceQuickFilters";
import { NumericValue } from "@/domains/horse/ui/HorseBits";
import { useRaceFilters, type RaceFilters } from "@/domains/race/application/hooks/useRaceFilters";
import { useState } from "react";
import { Race } from "@/platform/game/types";
import { Globe } from "lucide-react";
import { getRouteApi } from "@tanstack/react-router";

const racingRouteApi = getRouteApi("/racing");
type RacingSearch = {
  tab?: string;
  grade?: string;
  country?: string;
  surface?: string;
  track?: string;
  owned?: string;
  q?: string;
  stableId?: string;
  window?: string;
  trip?: string;
  discipline?: string;
  eligibleOnly?: string;
  openOnly?: string;
};

export function RacesTab() {
  const search = racingRouteApi.useSearch();
  const navigate = racingRouteApi.useNavigate() as unknown as (opts: {
    search: (prev: RacingSearch) => RacingSearch;
  }) => void;

  const filters: RaceFilters = {
    grade: search.grade || "all",
    country: search.country || "all",
    surface: search.surface || "all",
    track: search.track || "all",
    owned: search.owned || "all",
    q: search.q || "",
    stableId: search.stableId || undefined,
    window: search.window || "all",
    trip: search.trip || "all",
    discipline: search.discipline || "all",
    eligibleOnly: search.eligibleOnly || undefined,
    openOnly: search.openOnly || undefined,
  };

  const { grade, country, owned, q } = filters;
  const races = useRaces();
  const horses = useHorses();
  const claims = useGameWithShallow((s: GameState) => s.claims ?? []);
  const pendingIntents = useGameWithShallow((s: GameState) => s.pendingIntents ?? []);
  const day = useGame((s: GameState) => s.day);
  const cash = useGame((s) => s.cash);
  const fileClaim = useGame((s) => s.fileRaceClaim);
  const [viewMode, setViewMode] = useState<"grid" | "list">("list");
  const [enteringRace, setEnteringRace] = useState<Race | null>(null);

  const { filteredRaces, countries, tracks } = useRaceFilters(
    Object.values(races),
    day,
    filters,
    Object.values(horses),
  );

  const updateFilter = (key: keyof RaceFilters, value: string) => {
    navigate({
      search: (prev: RacingSearch) => ({ ...prev, [key]: value }),
    });
  };

  const patchFilters = (patch: Partial<RaceFilters>) => {
    navigate({ search: (prev: RacingSearch) => ({ ...prev, ...patch }) });
  };

  const resetAll = () =>
    navigate({
      search: (prev: RacingSearch) => ({
        ...prev,
        grade: "all",
        country: "all",
        surface: "all",
        track: "all",
        owned: "all",
        q: "",
        stableId: undefined,
        window: "all",
        trip: "all",
        discipline: "all",
        eligibleOnly: undefined,
        openOnly: undefined,
      }),
    });

  return (
    <div className="space-y-6 pb-20 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-success/20 pb-6">
        <div>
          <div className="flex items-center gap-2 text-success uppercase tracking-wide font-[family-name:var(--font-display)] text-xs font-bold mb-1 opacity-60">
            <Globe className="h-3.5 w-3.5" />
            Race Schedule
          </div>
          <h2 className="text-3xl font-bold tracking-tighter text-foreground font-[family-name:var(--font-display)]">
            Race Schedule
          </h2>
          <div className="flex items-center gap-3 mt-2 font-mono text-[10px] uppercase tracking-wide text-foreground/40">
            <span>
              Races Listed: <NumericValue value={filteredRaces.length} />
            </span>
            <span className="w-1 h-1 rounded-full bg-white/20" />
            <span>
              Regions: <NumericValue value={countries.length} />
            </span>
            <span className="w-1 h-1 rounded-full bg-white/20" />
            <span>
              Season Day: <NumericValue value={day} />
            </span>
          </div>
        </div>
      </div>

      <RaceQuickFilters
        filters={filters}
        onPatch={patchFilters}
        onReset={resetAll}
        matchCount={filteredRaces.length}
      />

      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-8 items-start">
        <RaceFilterPanel
          q={q}
          onSearchChange={(v) => updateFilter("q", v)}
          grade={grade}
          onGradeChange={(v) => updateFilter("grade", v)}
          country={country}
          onCountryChange={(v) => updateFilter("country", v)}
          owned={owned}
          onOwnedChange={(v) => updateFilter("owned", v)}
          countries={countries}
          onReset={resetAll}
        />

        <RaceFeed
          races={filteredRaces}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onEnterRace={setEnteringRace}
          horses={Object.values(horses)}
          claims={claims}
          pendingIntents={pendingIntents}
          cash={cash}
          fileClaim={fileClaim}
        />
      </div>

      {enteringRace && (
        <RaceEntry
          race={enteringRace}
          isOpen={!!enteringRace}
          onClose={() => setEnteringRace(null)}
        />
      )}
    </div>
  );
}
