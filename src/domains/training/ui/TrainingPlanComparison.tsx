import { Badge } from "@/shared/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Hint } from "@/shared/ui/Hint";
import { formatCurrency } from "@/shared/common/formatting";
import type { TrainingPlanComparisonRow } from "@/domains/training/simulation/trainingPlanComparison";

export function TrainingPlanComparison({
  rows,
  bestValueLabel,
  mostGainsLabel,
}: {
  rows: TrainingPlanComparisonRow[];
  bestValueLabel?: string;
  mostGainsLabel?: string;
}) {
  const bestValue = rows.find((row) => row.label === bestValueLabel);
  const mostGains = rows.find((row) => row.label === mostGainsLabel);
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="text-sm uppercase tracking-wide">
            Plan comparison — next 7 days
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Every option applied stable-wide, using current energy, race dates, facilities, cash and
            your daily cap.
          </p>
        </div>
        <Hint content="Expected stat gains use each workout's real success chance and multipliers, without facility or staff bonuses. Actual gains vary. Race-day and race-eve workouts are left out, and the daily cap and $5,000 cash reserve apply across the whole stable.">
          <button type="button" className="w-fit text-xs text-primary hover:underline">
            How estimates work
          </button>
        </Hint>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border border-border p-3">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Best value</div>
            <div className="mt-1 font-medium">{bestValue?.label ?? "No gains projected"}</div>
            {bestValue?.costPerPoint !== undefined && (
              <div className="text-sm text-muted-foreground">
                {formatCurrency(bestValue.costPerPoint)} per expected stat point
              </div>
            )}
          </div>
          <div className="rounded-md border border-border p-3">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Most gains</div>
            <div className="mt-1 font-medium">{mostGains?.label ?? "No gains projected"}</div>
            {mostGains && (
              <div className="text-sm text-muted-foreground">
                {mostGains.gain.toFixed(1)} expected points · {formatCurrency(mostGains.spend)}
              </div>
            )}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="text-xs uppercase text-muted-foreground">
              <tr>
                <th className="py-2 text-left">Plan</th>
                <th className="text-right">Workouts</th>
                <th className="text-right">Cost</th>
                <th className="text-right">Expected stat gain</th>
                <th className="text-right">Cost / point</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const isBest = bestValue?.label === row.label;
                const isMost = mostGains?.label === row.label;
                return (
                  <tr key={row.label} className="border-t border-border">
                    <td className="py-3 pr-3">
                      <div>{row.label}</div>
                      {(isBest || isMost) && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {isBest && <Badge variant="outline">Best value</Badge>}
                          {isMost && <Badge variant="secondary">Most gains</Badge>}
                        </div>
                      )}
                    </td>
                    <td className="text-right font-mono">{row.workouts}</td>
                    <td className="text-right font-mono">{formatCurrency(row.spend)}</td>
                    <td className="text-right font-mono text-success">+{row.gain.toFixed(1)}</td>
                    <td className="text-right font-mono">
                      {row.costPerPoint === undefined ? "—" : formatCurrency(row.costPerPoint)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
