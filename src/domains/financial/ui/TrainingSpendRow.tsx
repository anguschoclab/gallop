import { Link } from "@tanstack/react-router";
import { Dumbbell } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { formatCurrency } from "@/shared/common/formatting";
import type { TrainingSpendSummary } from "@/domains/financial/simulation/trainingSpend";

export function TrainingSpendRow({ summary }: { summary: TrainingSpendSummary }) {
  const max = Math.max(1, ...summary.days.map((row) => row.spend));
  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 space-y-0 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="flex items-center gap-2 text-sm uppercase tracking-wide">
          <Dumbbell className="h-4 w-4 text-primary" /> Training spend
        </CardTitle>
        <div className="flex flex-wrap gap-3 text-xs">
          <Link to="/workouts" className="text-primary hover:underline">
            Workout details
          </Link>
          <Link to="/trainingBudget" className="text-primary hover:underline">
            Training budget
          </Link>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ["Cash now", formatCurrency(summary.cash)],
            ["Today", formatCurrency(summary.today)],
            ["Last 7 days", formatCurrency(summary.total)],
            ["Average / day", formatCurrency(summary.average)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-md bg-muted/30 p-3">
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
                {label}
              </div>
              <div className="mt-1 font-mono text-lg">{value}</div>
            </div>
          ))}
        </div>
        <div
          className="grid grid-cols-7 gap-1 sm:gap-2"
          aria-label="Daily training costs for the last seven days"
        >
          {summary.days.map((row) => (
            <div key={row.day} className="min-w-0 text-center">
              <div className="font-mono text-[10px] sm:text-xs">{formatCurrency(row.spend)}</div>
              <div className="mt-1 flex h-12 items-end justify-center rounded bg-muted/30 p-1">
                <div
                  className="w-full max-w-8 rounded-sm bg-primary/70"
                  style={{ height: `${Math.max(row.spend > 0 ? 8 : 0, (row.spend / max) * 100)}%` }}
                  aria-hidden="true"
                />
              </div>
              <div className="mt-1 text-[10px] text-muted-foreground">Day {row.day}</div>
              <div className="text-[9px] text-muted-foreground">
                {row.cashShare === null ? "—" : `${(row.cashShare * 100).toFixed(1)}% of cash`}
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Seven-day training equals{" "}
          {summary.totalCashShare === null ? "—" : `${(summary.totalCashShare * 100).toFixed(1)}%`}{" "}
          of your current cash. Percentages compare each day&apos;s cost with cash now; they do not
          deduct it again.
        </p>
      </CardContent>
    </Card>
  );
}
