import { Link } from "@tanstack/react-router";
import { WalletCards } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { formatCurrency } from "@/shared/common/formatting";
import { useTrainingBudgetDashboard } from "@/domains/training/application/hooks/useTrainingBudgetDashboard";

export function TrainingBudgetDashboard() {
  const { view, spend, cash } = useTrainingBudgetDashboard();
  return (
    <Card>
      <CardHeader className="gap-2 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="flex items-center gap-2 font-display text-xl">
          <WalletCards className="h-5 w-5 text-primary" />
          Training Budget dashboard
        </CardTitle>
        <Link to="/trainingBudget" className="text-sm text-primary hover:underline">
          Manage training budget
        </Link>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            [
              "Daily training cap",
              view.dailyCap === null ? "No cap" : formatCurrency(view.dailyCap),
            ],
            ["Training spent today", formatCurrency(spend.today)],
            [
              "Next-day training",
              `${view.plannedWorkouts} workouts · ${formatCurrency(view.plannedSpend)}`,
            ],
            ["Cash available above reserve", formatCurrency(Math.max(0, cash - view.reserve))],
          ].map(([label, value]) => (
            <div key={label} className="rounded-md border border-border bg-muted/20 p-3 min-w-0">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-1 font-mono text-sm">{value}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {spend.days.map((d) => (
            <span key={d.day}>
              Day {d.day}: {formatCurrency(d.spend)}
            </span>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Next-day estimate from current cash, protecting {formatCurrency(view.reserve)}. Other
          bills and new race bookings may reduce it. Allocation is in name order; actual training
          follows roster order when funds are tight.
        </p>
        {view.rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Turn on Training Plan or Daily Auto-Entry to see affordable workouts.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {view.rows.map((r) => (
              <li
                key={r.horseId}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3"
              >
                <div className="min-w-0">
                  <Link
                    to="/stable/$horseId"
                    params={{ horseId: r.horseId }}
                    className="font-medium text-primary hover:underline"
                  >
                    {r.horseName}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {r.assessment.ok
                      ? `${r.assessment.trainingType.replace(/_/g, " ")} · ${formatCurrency(r.assessment.cost)}`
                      : r.assessment.reason === "cash_reserve"
                        ? "Paused to protect cash reserve"
                        : r.assessment.reason === "daily_cap"
                          ? "Daily cap exhausted"
                          : `Not eligible: ${r.assessment.reason.replace(/_/g, " ")}`}
                  </p>
                </div>
                <div className="text-right">
                  <Badge variant={r.assessment.ok ? "default" : "outline"}>
                    {r.assessment.ok ? "1 affordable workout" : "0 workouts"}
                  </Badge>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Cash after {formatCurrency(r.cashAfter)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
