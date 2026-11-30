import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  PolarRadiusAxis,
} from "recharts";
import type { Jockey } from "@/platform/game/types";

interface JockeyStatsGridProps {
  jockey: Jockey;
}

export function JockeyStatsGrid({ jockey }: JockeyStatsGridProps) {
  const statsData = [
    { stat: "PACE", value: jockey.stats.pacing },
    { stat: "POS", value: jockey.stats.positioning },
    { stat: "VIGOR", value: jockey.stats.vigor },
    { stat: "GATE", value: jockey.stats.gateSkill },
    { stat: "TEMP", value: jockey.stats.temperament },
  ];

  const winRate = jockey.careerStarts > 0 ? (jockey.careerWins / jockey.careerStarts) * 100 : 0;

  return (
    <div className="grid grid-cols-[1fr_120px] gap-4 items-center">
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-2">
          <div className="bg-black/20 p-2 border border-white/5">
            <div className="flex justify-between text-[9px] font-black uppercase tracking-wide text-blue-400/40 mb-1">
              <span>Strike Rate</span>
              <span className="font-mono text-foreground/80">{winRate.toFixed(1)}%</span>
            </div>
            <div className="h-1 bg-white/5 rounded-full overflow-hidden">
              <div className="h-full bg-blue-400/60" style={{ width: `${winRate}%` }} />
            </div>
          </div>
          <div className="bg-black/20 p-2 border border-white/5">
            <div className="flex justify-between text-[9px] font-black uppercase tracking-wide text-blue-400/40 mb-1">
              <span>Experience</span>
              <span className="font-mono text-foreground/80">{jockey.careerStarts} RUNS</span>
            </div>
            <div className="h-1 bg-white/5 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-400/60 opacity-30"
                style={{ width: `${Math.min(100, jockey.careerStarts / 10)}%` }}
              />
            </div>
          </div>
          {(jockey.jumpsStarts ?? 0) > 0 && (
            <div className="bg-black/20 p-2 border border-white/5">
              <div className="flex justify-between text-[9px] font-black uppercase tracking-wide text-amber-500/60 mb-1">
                <span>Jumps</span>
                <span className="font-mono text-foreground/80">
                  {jockey.jumpsWins ?? 0}W / {jockey.jumpsStarts}S
                </span>
              </div>
              <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500/60"
                  style={{
                    width: `${((jockey.jumpsWins ?? 0) / Math.max(1, jockey.jumpsStarts ?? 1)) * 100}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="h-[120px] w-[120px] relative shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart cx="50%" cy="50%" outerRadius="70%" data={statsData}>
            <PolarGrid
              stroke="color-mix(in oklab, var(--color-blue-400) 10%, transparent)"
              gridType="polygon"
            />
            <PolarAngleAxis
              dataKey="stat"
              tick={{
                fill: "var(--chart-axis)",
                fontSize: 7,
                fontFamily: "monospace",
                fontWeight: "bold",
              }}
            />
            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
            <Radar
              name="Skills"
              dataKey="value"
              stroke="var(--info)"
              strokeWidth={1.5}
              fill="var(--info)"
              fillOpacity={0.2}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
