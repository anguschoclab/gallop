import type { Horse, Jockey, Race } from "@/platform/game/types";
import { JockeyCard } from "@/domains/jockey/ui/JockeyCard";
import { getCompatibility } from "@/domains/race/application/raceFacade";
import { isJumpsDiscipline } from "@/domains/race/model/jumpsConstants";

function getTraitSynergyLabel(horse: Horse, jockey: Jockey, race?: Race): string | null {
  const traits = jockey.traits ?? [];
  if (race && isJumpsDiscipline(race.discipline) && traits.includes("jumps_specialist"))
    return "Jumps Specialist";
  const style = horse.runningStyle;
  if (traits.includes("gate_master") && style === "E") return "Gate Master Synergy";
  if (traits.includes("closer_instinct") && (style === "S" || style === "P"))
    return "Closer Instinct Synergy";
  if (traits.includes("pace_presser") && style === "EP") return "Pace Presser Synergy";
  return null;
}

interface Props {
  marketJockeys: Jockey[];
  selectedJockeyId: string | null;
  selectedHorse: Horse | undefined;
  race?: Race;
  onSelect: (id: string) => void;
}

export function JockeySelectionStep({
  marketJockeys,
  selectedJockeyId,
  selectedHorse,
  race,
  onSelect,
}: Props) {
  return (
    <div className="space-y-4 animate-in slide-in-from-right-4 duration-300">
      <h3 className="text-sm font-black uppercase tracking-widest text-muted-foreground">
        Select Jockey
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {marketJockeys.slice(0, 6).map((j: Jockey) => (
          <div
            key={j.id}
            onClick={() => onSelect(j.id)}
            className={`cursor-pointer transition-all ${selectedJockeyId === j.id ? "ring-2 ring-primary ring-offset-2 ring-offset-background rounded-xl" : ""}`}
          >
            <div className="relative">
              <JockeyCard jockey={j} isRetained={!!j.contractUntil} />
              {selectedHorse && (
                <div
                  className={`absolute top-2 right-2 px-2 py-0.5 rounded text-[8px] font-black uppercase ${
                    getCompatibility(selectedHorse, j) === "High"
                      ? "bg-success text-success-foreground"
                      : getCompatibility(selectedHorse, j) === "Poor"
                        ? "bg-destructive text-destructive-foreground"
                        : "bg-muted text-muted-foreground"
                  }`}
                >
                  {getCompatibility(selectedHorse, j)} Match
                </div>
              )}
              {selectedHorse && getTraitSynergyLabel(selectedHorse, j, race) && (
                <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded text-[8px] font-black uppercase bg-primary text-primary-foreground">
                  {getTraitSynergyLabel(selectedHorse, j, race)}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
