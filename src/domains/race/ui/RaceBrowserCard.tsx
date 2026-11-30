import { useMemo } from "react";
import { Card, CardContent } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { WeatherForecastStrip } from "@/domains/race/ui/WeatherForecastStrip";
import { gradeColor } from "@/domains/race/application/raceFacade";
import { getCountry } from "@/shared/data/gradedRaces";
import type { GameState, Race } from "@/platform/game/types";
import { useGameWithShallow } from "@/platform/game/store";
import { crowdForRace } from "@/domains/race/model/crowdSize";
import { isJumpsDiscipline } from "@/domains/race/model/jumpsConstants";

interface Props {
  race: Race;
}

export function RaceBrowserCard({ race }: Props) {
  const hasOwnedEntry = race.entries.some((e) => e.ownership?.type === "player");
  const horses = useGameWithShallow((s: GameState) => s.horses);
  const jockeys = useGameWithShallow((s: GameState) => s.jockeys);
  const crowd = useMemo(
    () =>
      crowdForRace(
        race,
        new Map(Object.entries(horses ?? {})),
        new Map(Object.entries(jockeys ?? {})),
      ),
    [race, horses, jockeys],
  );

  return (
    <Card
      className={`border-l-4 border-border ${hasOwnedEntry ? "border-l-success bg-success/10" : "border-l-primary"}`}
    >
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <h3 className="text-lg font-bold text-foreground font-[family-name:var(--font-display)]">
                {race.name}
              </h3>
              {race.graded?.grade && (
                <Badge variant="outline" className={gradeColor(race.graded.grade)}>
                  {race.graded.grade}
                </Badge>
              )}
              {isJumpsDiscipline(race.discipline) && (
                <Badge variant="outline" className="border-amber-500/40 text-amber-500 uppercase">
                  {race.discipline}
                </Badge>
              )}
              {hasOwnedEntry && <Badge className="bg-success text-background">Entered</Badge>}
              {race.resolved && (race.inquiries?.length ?? 0) > 0 && (
                <Badge variant="outline" className="border-amber-500/40 text-amber-500">
                  Stewards
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{race.graded?.track}</span>
              <span>· {race.graded && getCountry(race.graded.track)}</span>
              <span>· {race.distance}m</span>
              <span>· {race.graded?.surface}</span>
              <span>· Day {race.day}</span>
              <span>
                · Purse{" "}
                <span className="font-medium text-foreground">${race.purse.toLocaleString()}</span>
              </span>
              <span>· Crowd ~{crowd.toLocaleString("en-US")}</span>
            </div>
            <div className="mt-2">
              <WeatherForecastStrip
                trackId={race.graded?.trackId ?? race.trackId}
                trackCondition={race.trackCondition}
              />
            </div>
            {race.restrictions && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {race.restrictions.minAge !== undefined &&
                  race.restrictions.maxAge !== undefined && (
                    <Badge variant="outline" className="text-xs border-border text-foreground">
                      {race.restrictions.minAge}-{race.restrictions.maxAge}YO
                    </Badge>
                  )}
                {race.restrictions.minAge !== undefined &&
                  race.restrictions.maxAge === undefined && (
                    <Badge variant="outline" className="text-xs border-border text-foreground">
                      {race.restrictions.minAge}+ YO
                    </Badge>
                  )}
                {race.restrictions.gender && (
                  <Badge variant="outline" className="text-xs border-border text-foreground">
                    {race.restrictions.gender}
                  </Badge>
                )}
                {race.restrictions.minAgeNorthern !== undefined && (
                  <Badge variant="outline" className="text-xs border-border text-foreground">
                    {race.restrictions.minAgeNorthern}+ YO (Northern)
                  </Badge>
                )}
                {race.restrictions.minAgeSouthern !== undefined && (
                  <Badge variant="outline" className="text-xs border-border text-foreground">
                    {race.restrictions.minAgeSouthern}+ YO (Southern)
                  </Badge>
                )}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
