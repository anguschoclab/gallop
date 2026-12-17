import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Dumbbell, Info } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { PillToggleGroup } from "@/shared/ui/common/PillToggleGroup";
import { Hint } from "@/shared/ui/Hint";
import { useGameWithShallow } from "@/platform/game/store";
import { formatCurrency } from "@/shared/common/formatting";
import { buildWorkoutLedger } from "@/domains/training/simulation/workoutLedger";

const TITLE = "Workouts — Training Costs & Daily Cash Effect";
const DESC =
  "Every paid workout by your horses: what it cost, what it gained, and how daily training moves your stable's cash.";

type RangeKey = "7" | "30" | "all";
const RANGES: readonly { value: RangeKey; label: string }[] = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "all", label: "All time" },
];
const LOG_LIMIT = 100;
const CHART_DAYS = 30;

export const Route = createFileRoute("/workouts")({
  validateSearch: (search: Record<string, unknown>): { range?: RangeKey; horse?: string } => {
    const range = search["range"];
    const horse = search["horse"];
    return {
      ...(range === "7" || range === "all" ? { range } : {}),
      ...(typeof horse === "string" && horse ? { horse } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: WorkoutsPage,
});

function signedMoney(value: number): string {
  return `${value < 0 ? "−" : value > 0 ? "+" : ""}${formatCurrency(Math.abs(value))}`;
}

function moneyTone(value: number): string {
  return value > 0 ? "text-success" : value < 0 ? "text-destructive" : "text-muted-foreground";
}

function label(type: string): string {
  const text = type.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function gainsText(gains: Record<string, number>): string {
  const parts = Object.entries(gains)
    .filter(([, g]) => g !== 0)
    .map(([stat, g]) => `${label(stat)} +${g}`);
  return parts.join(", ");
}

function WorkoutsPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const range: RangeKey = search.range ?? "30";
  const horseFilter = search.horse ?? "all";

  const { horses, transactions, day, cash } = useGameWithShallow((s) => ({
    horses: s.horses,
    transactions: s.transactions,
    day: s.day,
    cash: s.cash,
  }));

  const fromDay = range === "all" ? 1 : Math.max(1, day - (Number(range) - 1));
  const ledger = useMemo(
    () =>
      buildWorkoutLedger({
        transactions: transactions ?? [],
        horses,
        fromDay,
        toDay: day,
        ...(horseFilter !== "all" ? { horseId: horseFilter } : {}),
      }),
    [transactions, horses, fromDay, day, horseFilter],
  );
  const horseOptions = useMemo(() => {
    const all = buildWorkoutLedger({
      transactions: transactions ?? [],
      horses,
      fromDay: 1,
      toDay: day,
    });
    return all.horses
      .map((h) => [h.horseId, h.horseName] as const)
      .sort((a, b) => a[1].localeCompare(b[1]));
  }, [transactions, horses, day]);

  const { totals } = ledger;
  const chartDays = [...ledger.days.slice(0, CHART_DAYS)].reverse();
  const maxSpend = Math.max(1, ...chartDays.map((d) => d.spend));
  const oneHorse = horseFilter !== "all";

  const cards: [string, string, string?][] = [
    ["Workout spend", formatCurrency(totals.spend)],
    ["Workouts", `${totals.workouts}`],
    ["Average per day", formatCurrency(totals.avgPerDay)],
    [
      "Share of spending",
      `${(totals.shareOfExpenses * 100).toFixed(1)}%`,
      "Workout spend as a share of all money your stable paid out in this period.",
    ],
    [
      "Cost per stat point",
      totals.costPerPoint !== undefined ? formatCurrency(totals.costPerPoint) : "—",
      "Workout spend divided by the speed, stamina, acceleration and other stat points those workouts gained. Workouts recorded before gains were itemised are left out.",
    ],
    ["Cash now", formatCurrency(cash)],
  ];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 font-display text-2xl">
          <Dumbbell className="h-5 w-5 text-primary" /> Workouts
        </h1>
        <p className="text-sm text-muted-foreground">
          Every paid workout, what it gained, and how daily training moves your cash. Each workout
          also appears in the{" "}
          <Link to="/financial-report" className="text-primary hover:underline">
            money ledger
          </Link>{" "}
          under Training.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <PillToggleGroup
          ariaLabel="Period"
          options={RANGES}
          value={range}
          onChange={(value) =>
            navigate({
              to: ".",
              search: (prev) => {
                const { range: _range, ...rest } = prev;
                return value === "30" ? rest : { ...rest, range: value };
              },
              replace: true,
            })
          }
        />
        <Select
          value={horseFilter}
          onValueChange={(value) =>
            navigate({
              to: ".",
              search: (prev) => {
                const { horse: _horse, ...rest } = prev;
                return value === "all" ? rest : { ...rest, horse: value };
              },
              replace: true,
            })
          }
        >
          <SelectTrigger className="w-48" aria-label="Filter by horse">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All horses</SelectItem>
            {horseOptions.map(([id, name]) => (
              <SelectItem key={id} value={id}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {cards.map(([name, value, hint]) => (
          <Card key={name}>
            <CardContent className="p-3">
              <div className="flex items-center gap-1 text-xs uppercase tracking-wide text-muted-foreground">
                {name}
                {hint && (
                  <Hint content={<span className="block max-w-xs">{hint}</span>}>
                    <button type="button" aria-label={`About ${name}`}>
                      <Info className="h-3 w-3" />
                    </button>
                  </Hint>
                )}
              </div>
              <div className="font-mono text-lg">{value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {totals.workouts === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            No paid workouts in this period. Train a horse from its page, or turn on Daily
            Auto-Entry in Settings so your horses work out each day, then advance a day.
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader className="space-y-1">
              <CardTitle className="text-sm uppercase tracking-wide">Daily cash effect</CardTitle>
              <p className="text-sm text-muted-foreground">
                Over this period your cash moved {signedMoney(totals.net)}. Without workouts it
                would have moved {signedMoney(totals.netWithoutWorkouts)}.
                {oneHorse && " Other costs and money in are for the whole stable."}
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div
                role="img"
                aria-label={`Workout spend per day for the last ${chartDays.length} training days`}
                className="flex h-28 items-end gap-1"
              >
                {chartDays.map((d) => (
                  <Hint
                    key={d.day}
                    content={`Day ${d.day}: ${formatCurrency(d.spend)} on ${d.workouts} workout${d.workouts === 1 ? "" : "s"}`}
                  >
                    <div
                      className="min-w-1 flex-1 bg-primary/70 hover:bg-primary"
                      style={{ height: `${Math.max(4, (d.spend / maxSpend) * 100)}%` }}
                    />
                  </Hint>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm [&_td:not(:first-child)]:pl-3 [&_th:not(:first-child)]:pl-3">
                  <thead className="text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="py-2 text-left">Day</th>
                      <th className="text-right">Workouts</th>
                      <th className="text-right">Workout cost</th>
                      <th className="text-right">Other costs</th>
                      <th className="text-right">Money in</th>
                      <th className="text-right">Cash change</th>
                      <th className="text-right">Without workouts</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono">
                    {ledger.days.map((d) => (
                      <tr key={d.day} className="border-t border-border">
                        <td className="py-2">{d.day}</td>
                        <td className="text-right">{d.workouts}</td>
                        <td className="text-right text-destructive">−{formatCurrency(d.spend)}</td>
                        <td className="text-right text-muted-foreground">
                          {d.otherExpenses ? `−${formatCurrency(d.otherExpenses)}` : "—"}
                        </td>
                        <td className="text-right text-muted-foreground">
                          {d.income ? `+${formatCurrency(d.income)}` : "—"}
                        </td>
                        <td className={`text-right ${moneyTone(d.net)}`}>{signedMoney(d.net)}</td>
                        <td className={`text-right ${moneyTone(d.netWithoutWorkouts)}`}>
                          {signedMoney(d.netWithoutWorkouts)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm uppercase tracking-wide">By horse</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-sm [&_td:not(:first-child)]:pl-3 [&_th:not(:first-child)]:pl-3">
                  <thead className="text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="py-2 text-left">Horse</th>
                      <th className="text-right">Workouts</th>
                      <th className="text-right">Spend</th>
                      <th className="text-right">Points gained</th>
                      <th className="text-right">Per point</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono">
                    {ledger.horses.map((h) => (
                      <tr key={h.horseId} className="border-t border-border">
                        <td className="py-2 font-sans">
                          {horses[h.horseId] ? (
                            <Link
                              to="/stable/$horseId"
                              params={{ horseId: h.horseId }}
                              className="hover:text-primary hover:underline"
                            >
                              {h.horseName}
                            </Link>
                          ) : (
                            h.horseName
                          )}
                        </td>
                        <td className="text-right">{h.workouts}</td>
                        <td className="text-right">{formatCurrency(h.spend)}</td>
                        <td className="text-right">{h.gainTotal ? `+${h.gainTotal}` : "—"}</td>
                        <td className="text-right text-muted-foreground">
                          {h.costPerPoint !== undefined ? formatCurrency(h.costPerPoint) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm uppercase tracking-wide">By workout type</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-sm [&_td:not(:first-child)]:pl-3 [&_th:not(:first-child)]:pl-3">
                  <thead className="text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="py-2 text-left">Workout</th>
                      <th className="text-right">Times</th>
                      <th className="text-right">Spend</th>
                      <th className="text-right">Points gained</th>
                      <th className="text-right">Per point</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono">
                    {ledger.types.map((t) => (
                      <tr key={t.type} className="border-t border-border">
                        <td className="py-2 font-sans">{label(t.type)}</td>
                        <td className="text-right">{t.workouts}</td>
                        <td className="text-right">{formatCurrency(t.spend)}</td>
                        <td className="text-right">{t.gainTotal ? `+${t.gainTotal}` : "—"}</td>
                        <td className="text-right text-muted-foreground">
                          {t.costPerPoint !== undefined ? formatCurrency(t.costPerPoint) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="space-y-1">
              <CardTitle className="text-sm uppercase tracking-wide">Workout log</CardTitle>
              {ledger.entries.length > LOG_LIMIT && (
                <p className="text-sm text-muted-foreground">
                  Showing the latest {LOG_LIMIT} of {ledger.entries.length} workouts.
                </p>
              )}
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm [&_td:not(:first-child)]:pl-3 [&_th:not(:first-child)]:pl-3">
                <thead className="text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2 text-left">Day</th>
                    <th className="text-left">Horse</th>
                    <th className="text-left">Workout</th>
                    <th className="text-right">Cost</th>
                    <th className="text-left pl-4">Gained</th>
                    <th className="text-right">Energy</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  {ledger.entries.slice(0, LOG_LIMIT).map((e) => (
                    <tr key={e.id} className="border-t border-border">
                      <td className="py-2">{e.day}</td>
                      <td className="font-sans">{e.horseName}</td>
                      <td className="font-sans">{label(e.type)}</td>
                      <td className="text-right text-destructive">−{formatCurrency(e.cost)}</td>
                      <td className="pl-4 font-sans">
                        {!e.itemised ? (
                          <span className="text-muted-foreground">Not recorded</span>
                        ) : e.gainTotal > 0 ? (
                          <span className="text-success">{gainsText(e.gains)}</span>
                        ) : (
                          <span className="text-muted-foreground">No gain</span>
                        )}
                      </td>
                      <td className="text-right text-muted-foreground">
                        {e.energy !== undefined ? Math.round(e.energy) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
