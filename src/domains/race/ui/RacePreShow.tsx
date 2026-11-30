import { useMemo } from "react";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { SilkDot } from "@/domains/shell/ui/SilkDot";
import { WeatherForecastStrip } from "@/domains/race/ui/WeatherForecastStrip";
import { TacticsAnalyzer } from "@/domains/tactics/ui/TacticsAnalyzer";
import { buildPreShowField } from "@/domains/race/application/raceFacade";
import { bestPerMileByHorse } from "@/domains/race/application/raceFacade";
import { formatClockTime } from "@/domains/race/application/raceFacade";
import { useGameWithShallow } from "@/platform/game/store";
import type { GameState } from "@/platform/game/types";
import { Flag, Play } from "lucide-react";
import type { TrackCondition } from "@/platform/game/types";
import { Hint } from "@/shared/ui/Hint";
import { crowdForRace } from "@/domains/race/model/crowdSize";
import { BookmarkMarks } from "@/domains/bookmarks/ui/BookmarkMarks";

interface RacePreShowProps {
  race: {
    id: string;
    name: string;
    distance: number;
    surface?: string;
    trackId?: string;
    trackCondition?: TrackCondition;
    graded?: { grade?: string; track?: string };
    purse?: number;
    entries?: { horseId: string; jockeyId?: string }[];
  };
  runners: { horseId: string; name: string; silk: string; owned: boolean }[];
  runnerOdds: Map<string, string>;
  onStart: () => void;
}

/**
 * RacePreShow — the pre-race build-up act of the race-day broadcast.
 *
 * Stakes hook, the field rendered as a betting card (silks + morning-line
 * odds + favourite/owner flags), weather strip, and a single Start Race CTA.
 * The live simulation is gated until the player presses Start.
 */
export function RacePreShow({ race, runners, runnerOdds, onStart }: RacePreShowProps) {
  const allRaces = useGameWithShallow((s: GameState) => s.races ?? []);
  const horses = useGameWithShallow((s: GameState) => s.horses);
  const jockeys = useGameWithShallow((s: GameState) => s.jockeys);
  const bestPace = useMemo(
    () => bestPerMileByHorse(Array.isArray(allRaces) ? allRaces : Object.values(allRaces ?? {})),
    [allRaces],
  );
  const crowd = useMemo(() => {
    if (!race.entries?.length) return null;
    return crowdForRace(
      race,
      new Map(Object.entries(horses ?? {})),
      new Map(Object.entries(jockeys ?? {})),
    );
  }, [race, horses, jockeys]);
  const field = buildPreShowField(runners, runnerOdds);
  const gradeLabel = race.graded?.grade ? `${race.graded.grade} Stakes` : "Race";
  const ownedRunner = runners.find((r) => r.owned);

  return (
    <div className="broadcast min-h-screen text-white bg-broadcast-track">
      <div className="relative z-10 max-w-3xl mx-auto p-6 space-y-6">
        {/* Stakes hook */}
        <div className="space-y-3">
          <Badge variant="g1" className="gap-1.5">
            <Flag className="h-3 w-3" />
            {gradeLabel}
          </Badge>
          <h1 className="text-3xl md:text-4xl font-black uppercase tracking-tight text-foreground">
            {race.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            {race.distance}m{race.surface ? ` · ${race.surface}` : ""}
            {race.graded?.track ? ` · ${race.graded.track}` : ""}
            {crowd != null ? ` · Crowd ~${crowd.toLocaleString("en-US")}` : ""}
          </p>
          <div className="pt-2">
            <WeatherForecastStrip trackId={race.trackId} trackCondition={race.trackCondition} />
          </div>
        </div>

        {/* The field, as a betting card */}
        <div className="border border-white/10 bg-black/20 rounded-lg overflow-hidden">
          <div className="grid grid-cols-[40px_1fr_90px_80px] gap-3 px-4 py-2 text-[10px] font-black uppercase tracking-wide text-muted-foreground border-b border-white/10">
            <span>Silk</span>
            <span>Runner</span>
            <Hint content="Each runner's fastest recorded pace, converted to seconds per mile so runs over different trips line up against each other. Lower is faster.">
              <span className="text-right cursor-help">Best / mi</span>
            </Hint>
            <span className="text-right">M/L</span>
          </div>
          {field.map((r) => (
            <div
              key={r.horseId}
              className="grid grid-cols-[40px_1fr_90px_80px] gap-3 px-4 py-2.5 items-center border-b border-white/5 last:border-b-0"
            >
              <SilkDot color={r.silk} size="md" />
              <div className="flex items-center gap-2 min-w-0">
                <span className="truncate text-foreground font-semibold">{r.name}</span>
                <BookmarkMarks runner={{ horseId: r.horseId, horse: horses?.[r.horseId] }} />
                {r.isFavourite && (
                  <Badge variant="g1" className="text-[9px] px-1.5 py-0">
                    FAV
                  </Badge>
                )}
                {r.owned && (
                  <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                    YOURS
                  </Badge>
                )}
              </div>
              {(() => {
                const best = bestPace.get(r.horseId);
                return (
                  <Hint
                    content={
                      best
                        ? `This horse's fastest run on record, converted to per-mile pace so it compares directly with the other runners here. Set in ${best.raceName} over ${best.distance}m: ${formatClockTime(best.seconds)} final time, ${formatClockTime(best.perMile)} per mile. Lower is faster.`
                        : "No finished race on record yet, so there is no pace to compare against."
                    }
                  >
                    <span className="text-right font-mono tabular-nums text-muted-foreground text-xs">
                      {best ? formatClockTime(best.perMile, 2, true) : "—"}
                    </span>
                  </Hint>
                );
              })()}
              <span className="text-right font-mono text-foreground tabular-nums">
                {r.oddsLabel}
              </span>
            </div>
          ))}
        </div>

        {/* Tactics analyzer for player's entered horse */}
        {ownedRunner && <TacticsAnalyzer horseId={ownedRunner.horseId} raceId={race.id} />}

        {/* Start CTA */}
        <div className="flex justify-center pt-2">
          <Button size="xl" onClick={onStart}>
            <Play className="h-5 w-5" />
            Start Race
          </Button>
        </div>
      </div>
    </div>
  );
}
