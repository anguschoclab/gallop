/**
 * stable-rankings.tsx - Stable league table recorded daily.
 *
 * Shows the player's stable rank, roster ranking points, earned points,
 * windowed earnings, normalized reputation and roster market value against
 * every NPC stable, with per-stable trends and a day-by-day history table.
 *
 * Dependencies: @/game/store, @/core/stable/stableRankings,
 *   @/core/stable/stableReputationTier, @/core/reputation, @/core/horse/ownership
 * Related files: src/routes/rankings-history.tsx (per-horse equivalent),
 *   src/core/time/phases/dailySnapshotPhase.ts (records the snapshots)
 */

import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Building2 } from "lucide-react";
import { Card, CardContent } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { Badge } from "@/shared/ui/badge";
import { Sparkline } from "@/shared/ui/charts/Sparkline";
import { SilkDot } from "@/domains/shell/ui/SilkDot";
import { PillToggleGroup } from "@/shared/ui/common/PillToggleGroup";
import { useGameWithShallow } from "@/platform/game/store";
import { formatCurrency } from "@/shared/common/formatting";
import {
  computeStableRankings,
  stableCashChange,
  type StableCashChange,
  type StableRankingsHistory,
  type StableRankingsSnapshot,
} from "@/domains/stable/simulation/stableRankings";
import { getStableReputationTierMeta } from "@/domains/stable/simulation/stableReputationTier";
import { formatReputationTier } from "@/domains/reputation/simulation";
import { Hint } from "@/shared/ui/Hint";
import {
  computeHorseContributions,
  type HorseContributionRow,
} from "@/domains/stable/simulation/horseContributions";
import {
  EMPTY_TRAINING_TOTALS,
  trainingCostPerPoint,
  type StableTrainingTotals,
} from "@/domains/training/model/stableTraining";

const TRAINING_HINT =
  "What the stable has paid for workouts, the stat points those workouts gained, and the cost per point. Counted from the day this was added to your game, so older workouts are not included.";

const EMPTY_HISTORY: StableRankingsHistory = {};

const SORT_KEYS = [
  { value: "cash", label: "Cash" },
  { value: "wins", label: "Wins" },
  { value: "reputation", label: "Prestige" },
  { value: "training", label: "Training" },
  { value: "points", label: "Points" },
  { value: "earnedPoints", label: "Earned pts" },
  { value: "earnings", label: "Earnings" },
  { value: "price", label: "Value" },
] as const;
type SortKey = (typeof SORT_KEYS)[number]["value"];

export const Route = createFileRoute("/stable-rankings")({
  head: () => ({
    meta: [
      { title: "Stable Rankings — Cash, Prestige, Wins & Profitability" },
      {
        name: "description",
        content:
          "Compare every stable's cash, prestige, wins and cash growth to see which racing houses are truly profitable.",
      },
      { property: "og:title", content: "Stable Rankings — Cash, Prestige, Wins & Profitability" },
      {
        property: "og:description",
        content: "A daily league table of stable cash, prestige, wins and profitability.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: StableRankingsPage,
});

/** Direction-aware delta: for rank lower is better, for the rest higher is better. */
function delta(
  now: number | null,
  then: number | null | undefined,
  lowerIsBetter = false,
): { text: string; up: boolean } | null {
  if (now === null || then == null || then === now) return null;
  const d = now - then;
  return {
    text: `${d > 0 ? "+" : "−"}${Math.abs(Math.round(d * 10) / 10)}`,
    up: lowerIsBetter ? d < 0 : d > 0,
  };
}

interface StableRow {
  stableId: string;
  name: string;
  isPlayer: boolean;
  silkColor: string | undefined;
  latest: StableRankingsSnapshot;
  prev: StableRankingsSnapshot | undefined;
  snaps: StableRankingsSnapshot[];
  cashChange: StableCashChange | null;
  training: StableTrainingTotals;
}

function sortValue(row: StableRow, key: SortKey): number {
  return key === "training" ? row.training.spend : row.latest[key];
}

function perPointText(totals: StableTrainingTotals): string {
  const cpp = trainingCostPerPoint(totals);
  return cpp === null ? "—" : formatCurrency(cpp);
}

function StableRankingsPage() {
  const history = useGameWithShallow(
    (s) => (s.stableRankingsHistory as StableRankingsHistory | undefined) ?? EMPTY_HISTORY,
  );
  const npcStables = useGameWithShallow((s) => s.npcStables ?? []);
  const horses = useGameWithShallow((s) => Object.values(s.horses ?? {}));
  const playerProfile = useGameWithShallow((s) => s.playerProfile);
  const reputation = useGameWithShallow((s) => s.reputation);
  const playerCash = useGameWithShallow((s) => s.cash ?? 0);
  const day = useGameWithShallow((s) => s.day);
  const transactions = useGameWithShallow((s) => s.transactions);
  const journal = useGameWithShallow((s) => s.strategyJournal);
  const stableTraining = useGameWithShallow((s) => s.stableTraining);
  const [horseScope, setHorseScope] = useState<"auto" | "all">("auto");
  const horseRows = useMemo(
    () =>
      computeHorseContributions({
        horses,
        transactions: transactions ?? [],
        reputationEvents: reputation?.events ?? [],
        journal: journal ?? [],
        day,
      }),
    [horses, transactions, reputation?.events, journal, day],
  );
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("cash");

  const rows = useMemo<StableRow[]>(() => {
    const current = computeStableRankings({
      horses,
      npcStables,
      playerReputationScore: reputation?.score ?? 0,
      playerCash,
      playerProfile,
      day,
    });
    return current.map((row) => {
      const snaps = history[row.stableId] ?? [];
      const lastSnapshot = snaps[snaps.length - 1];
      const prev = lastSnapshot?.day === day ? snaps[snaps.length - 2] : lastSnapshot;
      return {
        stableId: row.stableId,
        name: row.name,
        isPlayer: row.isPlayer,
        silkColor: row.silkColor,
        latest: {
          day,
          rank: row.rank,
          points: row.points,
          earnedPoints: row.earnedPoints,
          earnings: row.earnings,
          reputation: row.reputation,
          price: row.price,
          cash: row.cash,
          wins: row.wins,
        },
        prev,
        snaps,
        cashChange: stableCashChange(snaps, row.cash, day),
        training: stableTraining?.[row.stableId] ?? EMPTY_TRAINING_TOTALS,
      };
    });
  }, [
    history,
    horses,
    npcStables,
    playerCash,
    playerProfile,
    reputation?.score,
    day,
    stableTraining,
  ]);

  const sorted = useMemo(
    () => [...rows].sort((a, b) => sortValue(b, sortKey) - sortValue(a, sortKey)),
    [rows, sortKey],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter((r) => r.name.toLowerCase().includes(q));
  }, [sorted, query]);

  const playerRow = rows.find((r) => r.isPlayer) ?? null;
  const selected = selectedId
    ? (rows.find((r) => r.stableId === selectedId) ?? null)
    : (playerRow ?? rows[0] ?? null);

  return (
    <div className="space-y-4 p-4">
      <header className="flex items-center gap-2">
        <Building2 className="h-5 w-5 text-primary" />
        <div>
          <h1 className="text-3xl font-black font-[family-name:var(--font-display)] text-foreground">
            Stable Rankings
          </h1>
          <p className="text-sm text-muted-foreground">
            Cash, prestige, wins and profitability for every racing house — updated daily
          </p>
        </div>
      </header>

      {Object.keys(history).length === 0 ? (
        <Card className="border-primary/20 bg-slate-900/40">
          <CardContent className="p-3 text-xs text-muted-foreground">
            Current totals are live. Advance a day to start recording cash-growth and profitability
            trends.
          </CardContent>
        </Card>
      ) : null}

      {rows.length === 0 ? (
        <Card className="border-white/5 bg-slate-900/40">
          <CardContent className="p-6 text-center text-[11px] font-mono uppercase tracking-wide text-foreground/40">
            No stable rankings recorded yet. Advance a day and snapshots will appear here.
          </CardContent>
        </Card>
      ) : (
        <>
          {playerRow ? (
            <Card className="border-primary/30 bg-slate-900/40">
              <CardContent className="flex flex-wrap items-center gap-4 p-4">
                <div className="min-w-[160px] flex-1">
                  <Link
                    to="/stable"
                    className="text-base font-black text-primary hover:text-primary"
                  >
                    {playerRow.name}
                  </Link>
                  <p className="text-[10px] font-mono uppercase tracking-wide text-foreground/40">
                    Your stable · {playerRow.snaps.length} daily snapshot
                    {playerRow.snaps.length === 1 ? "" : "s"} ·{" "}
                    {formatReputationTier(reputation?.tier ?? "unknown")}
                  </p>
                </div>
                <DeltaStat
                  label="Rank"
                  value={playerRow.latest.rank ? `#${playerRow.latest.rank}` : "Unranked"}
                  d={delta(playerRow.latest.rank, playerRow.prev?.rank, true)}
                  rankDelta
                />
                <DeltaStat
                  label="Points"
                  value={playerRow.latest.points.toFixed(1)}
                  d={delta(playerRow.latest.points, playerRow.prev?.points)}
                />
                <DeltaStat
                  label="Earned pts"
                  value={playerRow.latest.earnedPoints.toFixed(1)}
                  d={delta(playerRow.latest.earnedPoints, playerRow.prev?.earnedPoints)}
                />
                <DeltaStat
                  label="Earnings (365d)"
                  value={formatCurrency(playerRow.latest.earnings)}
                  d={delta(playerRow.latest.earnings, playerRow.prev?.earnings)}
                />
                <DeltaStat label="Cash" value={formatCurrency(playerRow.latest.cash)} d={null} />
                <CashTrendStat change={playerRow.cashChange} />
                <DeltaStat
                  label="Prestige"
                  value={String(playerRow.latest.reputation)}
                  d={delta(playerRow.latest.reputation, playerRow.prev?.reputation)}
                />
                <DeltaStat
                  label="Wins (365d)"
                  value={String(playerRow.latest.wins)}
                  d={delta(playerRow.latest.wins, playerRow.prev?.wins)}
                />
                <DeltaStat
                  label="Roster value"
                  value={formatCurrency(playerRow.latest.price)}
                  d={delta(playerRow.latest.price, playerRow.prev?.price)}
                />
                <Stat label="Training spend" value={formatCurrency(playerRow.training.spend)} />
                <Stat label="Stat points" value={`+${playerRow.training.gain}`} />
                <Stat label="Per point" value={perPointText(playerRow.training)} />
              </CardContent>
            </Card>
          ) : null}

          <HorseContributions rows={horseRows} scope={horseScope} onScope={setHorseScope} />

          <Card className="border-white/5 bg-slate-900/40">
            <CardContent className="space-y-2 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search stables…"
                  aria-label="Search ranked stables"
                  className="h-8 max-w-xs text-xs"
                />
                <PillToggleGroup
                  label="Sort by"
                  options={SORT_KEYS}
                  value={sortKey}
                  onChange={(k) => setSortKey(k as SortKey)}
                  ariaLabel="Sort stable rankings"
                />
              </div>
              <div className="space-y-2 md:hidden">
                {filtered.map((r) => (
                  <button
                    key={r.stableId}
                    type="button"
                    aria-label={`View ${r.name} ranking details`}
                    onClick={() => setSelectedId(r.stableId)}
                    className={`w-full rounded-lg border p-3 text-left transition-colors ${
                      selected?.stableId === r.stableId
                        ? "border-primary/40 bg-primary/10"
                        : r.isPlayer
                          ? "border-primary/20 bg-primary/5"
                          : "border-border bg-card"
                    }`}
                  >
                    <span className="mb-3 flex items-center gap-2">
                      <span className="w-5 text-right font-mono text-xs font-black text-primary">
                        {r.latest.rank ?? "—"}
                      </span>
                      {r.silkColor ? <SilkDot color={r.silkColor} size="sm" /> : null}
                      <span
                        className={`min-w-0 flex-1 truncate text-xs font-bold ${r.isPlayer ? "text-primary" : "text-foreground"}`}
                      >
                        {r.name}
                      </span>
                    </span>
                    <span className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <MobileStat label="Cash" value={formatCurrency(r.latest.cash)} />
                      <MobileStat label="Prestige" value={String(r.latest.reputation)} />
                      <MobileStat label="Wins (365d)" value={String(r.latest.wins)} />
                      <MobileCashTrend change={r.cashChange} />
                      <MobileStat label="Training spend" value={formatCurrency(r.training.spend)} />
                      <MobileStat
                        label="Stat points"
                        value={`+${r.training.gain} (${perPointText(r.training)} each)`}
                      />
                    </span>
                  </button>
                ))}
                {filtered.length === 0 ? (
                  <p className="p-3 text-center text-[10px] font-mono uppercase text-muted-foreground">
                    No stables match.
                  </p>
                ) : null}
              </div>
              <div className="hidden max-h-[560px] overflow-auto md:block">
                <table className="w-full min-w-[1320px] text-[11px] font-mono">
                  <thead className="sticky top-0 bg-slate-900">
                    <tr className="border-b border-white/10 text-left text-[10px] uppercase tracking-wide text-foreground/40">
                      <th scope="col" className="p-2 w-8 text-right">
                        #
                      </th>
                      <th scope="col" className="p-2">
                        Stable
                      </th>
                      <th scope="col" className="p-2 text-right">
                        Cash
                      </th>
                      <th scope="col" className="p-2 text-right">
                        <Hint content="Current cash compared with the latest snapshot at least 7 days ago. Early in a save, the oldest prior day is used and the actual period is shown. Positive growth means profitable; negative growth means cash is declining.">
                          <span tabIndex={0}>Cash trend</span>
                        </Hint>
                      </th>
                      <th scope="col" className="p-2 text-right">
                        Prestige
                      </th>
                      <th scope="col" className="p-2 text-right">
                        Wins
                      </th>
                      <th scope="col" className="p-2 text-right">
                        <Hint content={TRAINING_HINT}>
                          <span tabIndex={0}>Training</span>
                        </Hint>
                      </th>
                      <th scope="col" className="p-2 text-right">
                        Stat pts
                      </th>
                      <th scope="col" className="p-2 text-right">
                        Per pt
                      </th>
                      <th scope="col" className="p-2 text-right">
                        Points
                      </th>
                      <th scope="col" className="p-2 text-right">
                        Earned
                      </th>
                      <th scope="col" className="p-2 text-right">
                        Earnings
                      </th>
                      <th scope="col" className="p-2 text-right">
                        Value
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filtered.map((r) => (
                      <tr
                        key={r.stableId}
                        onClick={() => setSelectedId(r.stableId)}
                        className={`cursor-pointer transition-colors ${
                          selected?.stableId === r.stableId
                            ? "bg-white/10"
                            : r.isPlayer
                              ? "bg-primary/10 hover:bg-primary/15"
                              : "hover:bg-white/5"
                        }`}
                      >
                        <td className="p-2 text-right tabular-nums font-black text-primary">
                          {r.latest.rank ?? "—"}
                        </td>
                        <td className="p-2">
                          <span className="flex items-center gap-2 font-sans font-bold">
                            {r.silkColor ? <SilkDot color={r.silkColor} size="sm" /> : null}
                            <span className={r.isPlayer ? "text-primary" : "text-foreground/80"}>
                              {r.isPlayer ? (
                                r.name
                              ) : (
                                <Link
                                  to="/npc-stables/$stableId"
                                  params={{ stableId: r.stableId }}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {r.name}
                                </Link>
                              )}
                            </span>
                            {!r.isPlayer ? (
                              <Badge
                                variant="outline"
                                className="text-[8px] h-3.5 px-1 text-foreground/40 border-white/10"
                              >
                                {getStableReputationTierMeta(r.latest.reputation).label}
                              </Badge>
                            ) : null}
                          </span>
                        </td>
                        <td className="p-2 text-right tabular-nums font-bold text-foreground">
                          {formatCurrency(r.latest.cash)}
                        </td>
                        <td className="p-2 text-right">
                          <CashChangeCell change={r.cashChange} />
                        </td>
                        <td className="p-2 text-right tabular-nums text-foreground/80">
                          {r.latest.reputation}
                        </td>
                        <td className="p-2 text-right tabular-nums font-bold text-foreground/80">
                          {r.latest.wins}
                        </td>
                        <td className="p-2 text-right tabular-nums text-foreground/80">
                          {formatCurrency(r.training.spend)}
                        </td>
                        <td className="p-2 text-right tabular-nums text-foreground/80">
                          +{r.training.gain}
                        </td>
                        <td className="p-2 text-right tabular-nums text-foreground/80">
                          {perPointText(r.training)}
                        </td>
                        <td className="p-2 text-right tabular-nums text-foreground/80">
                          {r.latest.points.toFixed(1)}
                        </td>
                        <td className="p-2 text-right tabular-nums text-foreground/80">
                          {r.latest.earnedPoints.toFixed(1)}
                        </td>
                        <td className="p-2 text-right tabular-nums text-foreground/80">
                          {formatCurrency(r.latest.earnings)}
                        </td>
                        <td className="p-2 text-right tabular-nums text-foreground/80">
                          {formatCurrency(r.latest.price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filtered.length === 0 ? (
                  <p className="p-3 text-[10px] font-mono uppercase text-foreground/30">
                    No stables match.
                  </p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          {selected ? (
            <div className="space-y-4">
              <Card className="border-white/5 bg-slate-900/40">
                <CardContent className="flex flex-wrap items-center gap-4 p-4">
                  <div className="min-w-[160px] flex-1">
                    {selected.isPlayer ? (
                      <Link
                        to="/stable"
                        className="text-base font-black text-primary hover:text-primary"
                      >
                        {selected.name}
                      </Link>
                    ) : (
                      <Link
                        to="/npc-stables/$stableId"
                        params={{ stableId: selected.stableId }}
                        className="text-base font-black text-foreground hover:text-primary"
                      >
                        {selected.name}
                      </Link>
                    )}
                    <p className="text-[10px] font-mono uppercase tracking-wide text-foreground/40">
                      {selected.isPlayer
                        ? formatReputationTier(reputation?.tier ?? "unknown")
                        : getStableReputationTierMeta(selected.latest.reputation).label}{" "}
                      · {selected.snaps.length} daily snapshot
                      {selected.snaps.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <Stat
                    label="Rank"
                    value={selected.latest.rank ? `#${selected.latest.rank}` : "Unranked"}
                  />
                  <Stat label="Points" value={selected.latest.points.toFixed(1)} />
                  <Stat label="Earned pts" value={selected.latest.earnedPoints.toFixed(1)} />
                  <Stat label="Earnings (365d)" value={formatCurrency(selected.latest.earnings)} />
                  <Stat label="Cash" value={formatCurrency(selected.latest.cash)} />
                  <CashTrendStat change={selected.cashChange} />
                  <Stat label="Prestige" value={String(selected.latest.reputation)} />
                  <Stat label="Wins (365d)" value={String(selected.latest.wins)} />
                  <Stat label="Roster value" value={formatCurrency(selected.latest.price)} />
                  <Stat label="Training spend" value={formatCurrency(selected.training.spend)} />
                  <Stat
                    label="Stat points"
                    value={`+${selected.training.gain} (${selected.training.workouts} workouts)`}
                  />
                  <Stat label="Per point" value={perPointText(selected.training)} />
                </CardContent>
              </Card>

              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <TrendCard
                  title="Rank (lower is better)"
                  data={selected.snaps.filter((s) => s.rank !== null).map((s) => -(s.rank ?? 0))}
                />
                <TrendCard
                  title="Cash"
                  data={selected.snaps.filter((s) => Number.isFinite(s.cash)).map((s) => s.cash)}
                />
                <TrendCard title="Prestige" data={selected.snaps.map((s) => s.reputation)} />
                <TrendCard title="Roster value" data={selected.snaps.map((s) => s.price)} />
              </div>

              <Card className="border-white/5 bg-slate-900/40">
                <CardContent className="p-0">
                  <table className="w-full text-[11px] font-mono">
                    <thead>
                      <tr className="border-b border-white/10 text-left text-[10px] uppercase tracking-wide text-foreground/40">
                        <th scope="col" className="p-2">
                          Day
                        </th>
                        <th scope="col" className="p-2 text-right">
                          Cash
                        </th>
                        <th scope="col" className="p-2 text-right">
                          Wins
                        </th>
                        <th scope="col" className="p-2 text-right">
                          Rank
                        </th>
                        <th scope="col" className="p-2 text-right">
                          Points
                        </th>
                        <th scope="col" className="p-2 text-right">
                          Earned
                        </th>
                        <th scope="col" className="p-2 text-right">
                          Earnings
                        </th>
                        <th scope="col" className="p-2 text-right">
                          Prestige
                        </th>
                        <th scope="col" className="p-2 text-right">
                          Value
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {[...selected.snaps].reverse().map((s: StableRankingsSnapshot) => (
                        <tr key={s.day} className="text-foreground/80">
                          <td className="p-2 tabular-nums">Day {s.day}</td>
                          <td className="p-2 text-right tabular-nums">
                            {Number.isFinite(s.cash) ? formatCurrency(s.cash) : "—"}
                          </td>
                          <td className="p-2 text-right tabular-nums">
                            {Number.isFinite(s.wins) ? s.wins : "—"}
                          </td>
                          <td className="p-2 text-right tabular-nums font-black text-primary">
                            {s.rank ? `#${s.rank}` : "Unranked"}
                          </td>
                          <td className="p-2 text-right tabular-nums">{s.points.toFixed(1)}</td>
                          <td className="p-2 text-right tabular-nums">
                            {s.earnedPoints.toFixed(1)}
                          </td>
                          <td className="p-2 text-right tabular-nums">
                            {formatCurrency(s.earnings)}
                          </td>
                          <td className="p-2 text-right tabular-nums">{s.reputation}</td>
                          <td className="p-2 text-right tabular-nums">{formatCurrency(s.price)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

const HORSE_SCOPES: readonly { value: "auto" | "all"; label: string }[] = [
  { value: "auto", label: "Auto-entered" },
  { value: "all", label: "All my horses" },
];

function HorseContributions({
  rows,
  scope,
  onScope,
}: {
  rows: HorseContributionRow[];
  scope: "auto" | "all";
  onScope: (s: "auto" | "all") => void;
}) {
  if (rows.length === 0) return null;
  const shown = scope === "auto" ? rows.filter((r) => r.autoEntered) : rows;
  const total = shown.reduce(
    (t, r) => ({
      wins: t.wins + r.wins,
      cashNet: t.cashNet + r.cashNet,
      prestige: t.prestige + r.prestige,
      workoutSpend: t.workoutSpend + r.workoutSpend,
      statGain: t.statGain + r.statGain,
    }),
    { wins: 0, cashNet: 0, prestige: 0, workoutSpend: 0, statGain: 0 },
  );
  const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}`;
  const tone = (n: number) =>
    n > 0 ? "text-success" : n < 0 ? "text-destructive" : "text-foreground/60";
  return (
    <Card className="border-white/5 bg-slate-900/40">
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-black uppercase tracking-wide text-foreground">
              Your horses
            </h2>
            <p className="text-xs text-muted-foreground">
              What each horse has added to your stable: cash after entry and jockey fees, what its
              workouts cost and gained, prestige and wins.
            </p>
          </div>
          <PillToggleGroup
            options={HORSE_SCOPES}
            value={scope}
            onChange={onScope}
            ariaLabel="Which horses to show"
          />
        </div>
        {shown.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No horse has been entered automatically yet. Turn on Daily Auto-Entry in Settings and
            advance a day, or switch to All my horses.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-6">
              <Stat label="Horses" value={String(shown.length)} />
              <Stat label="Wins" value={String(total.wins)} />
              <Stat label="Cash after fees" value={signedCurrency(total.cashNet)} />
              <Stat label="Workout cost" value={formatCurrency(total.workoutSpend)} />
              <Stat label="Stat points" value={`+${total.statGain}`} />
              <Stat
                label="Cash after workouts"
                value={signedCurrency(total.cashNet - total.workoutSpend)}
              />
              <Stat label="Prestige" value={signed(total.prestige)} />
            </div>
            <ul className="divide-y divide-white/5">
              {shown.map((r) => (
                <li key={r.horseId} className="py-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <div className="min-w-0">
                      <Link
                        to="/stable/$horseId"
                        params={{ horseId: r.horseId }}
                        className="block text-sm font-bold text-primary"
                      >
                        {r.horseName}
                      </Link>
                      <p className="text-[10px] font-mono uppercase tracking-wide text-foreground/40">
                        {r.autoEntered ? "Auto-entered · " : ""}
                        {r.starts} start{r.starts === 1 ? "" : "s"}
                        {r.nextRace ? ` · next: ${r.nextRace.name} (day ${r.nextRace.day})` : ""}
                      </p>
                    </div>
                    <p className="shrink-0 text-xs tabular-nums text-foreground/60">
                      Value {formatCurrency(r.value)}
                    </p>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums">
                    <p>
                      <span className="text-foreground/40">Cash </span>
                      <span className={`font-bold ${tone(r.cashNet)}`}>
                        {signedCurrency(r.cashNet)}
                      </span>
                    </p>
                    <p>
                      <span className="text-foreground/40">Workouts </span>
                      <span className="font-bold text-foreground">
                        {r.workouts ? `−${formatCurrency(r.workoutSpend)}` : "—"}
                      </span>
                      {r.workouts > 0 && (
                        <span className="text-foreground/60"> · +{r.statGain} pts</span>
                      )}
                    </p>
                    <p>
                      <span className="text-foreground/40">After workouts </span>
                      <span className={`font-bold ${tone(r.cashAfterTraining)}`}>
                        {signedCurrency(r.cashAfterTraining)}
                      </span>
                    </p>
                    <p>
                      <span className="text-foreground/40">Prestige </span>
                      <span className={`font-bold ${tone(r.prestige)}`}>{signed(r.prestige)}</span>
                    </p>
                    <p>
                      <span className="text-foreground/40">Wins </span>
                      <span className="font-bold text-foreground">{r.wins}</span>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function MobileStat({ label, value }: { label: string; value: string }) {
  return (
    <span className="block">
      <span className="block text-[9px] font-mono uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className="block text-sm font-black tabular-nums text-foreground">{value}</span>
    </span>
  );
}

function MobileCashTrend({ change }: { change: StableCashChange | null }) {
  return (
    <span className="block">
      <span className="block text-[9px] font-mono uppercase tracking-wide text-muted-foreground">
        Cash trend
      </span>
      <span
        className={`block text-sm font-black tabular-nums ${
          change && change.amount > 0
            ? "text-success"
            : change && change.amount < 0
              ? "text-destructive"
              : "text-foreground"
        }`}
      >
        {change ? signedCurrency(change.amount) : "—"}
      </span>
      <span className="block text-[9px] font-mono uppercase text-muted-foreground">
        {change ? `${change.days}d · ${profitabilityLabel(change)}` : "No earlier snapshot"}
      </span>
    </span>
  );
}

function signedCurrency(amount: number): string {
  return `${amount > 0 ? "+" : ""}${formatCurrency(amount)}`;
}

function profitabilityLabel(change: StableCashChange): string {
  if (change.amount > 0) return "Profitable";
  if (change.amount < 0) return "Cash down";
  return "Flat";
}

function CashTrendStat({ change }: { change: StableCashChange | null }) {
  return (
    <div>
      <p className="text-[9px] font-mono uppercase tracking-wide text-foreground/40">Cash trend</p>
      <p
        className={`text-sm font-black tabular-nums ${
          change && change.amount > 0
            ? "text-success"
            : change && change.amount < 0
              ? "text-destructive"
              : "text-foreground"
        }`}
      >
        {change ? signedCurrency(change.amount) : "—"}
      </p>
      <p className="text-[9px] font-mono uppercase tracking-wide text-foreground/40">
        {change ? `${change.days}d · ${profitabilityLabel(change)}` : "No earlier snapshot"}
      </p>
    </div>
  );
}

function CashChangeCell({ change }: { change: StableCashChange | null }) {
  if (!change) {
    return (
      <span className="text-foreground/30" title="Advance a day to record a cash baseline">
        —
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col items-end">
      <span
        className={`font-bold tabular-nums ${
          change.amount > 0
            ? "text-success"
            : change.amount < 0
              ? "text-destructive"
              : "text-muted-foreground"
        }`}
      >
        {signedCurrency(change.amount)}
      </span>
      <span className="text-[8px] uppercase tracking-wide text-foreground/40">
        {change.days}d · {profitabilityLabel(change)}
      </span>
    </span>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[9px] font-mono uppercase tracking-wide text-foreground/40">{label}</p>
      <p className="text-sm font-black tabular-nums text-foreground">{value}</p>
    </div>
  );
}

function DeltaStat({
  label,
  value,
  d,
  rankDelta = false,
}: {
  label: string;
  value: string;
  d: { text: string; up: boolean } | null;
  rankDelta?: boolean;
}) {
  return (
    <div>
      <p className="text-[9px] font-mono uppercase tracking-wide text-foreground/40">{label}</p>
      <p className="text-sm font-black tabular-nums text-foreground">
        {value}
        {d ? (
          <span
            className={`ml-1.5 text-[10px] font-mono tabular-nums ${
              d.up ? "text-success" : "text-destructive"
            }`}
          >
            {rankDelta ? (d.up ? "▲" : "▼") + d.text.replace(/^[+−]/, "") : d.text}
          </span>
        ) : null}
      </p>
    </div>
  );
}

function TrendCard({ title, data }: { title: string; data: number[] }) {
  return (
    <Card className="border-white/5 bg-slate-900/40">
      <CardContent className="p-3">
        <p className="mb-1 text-[10px] font-mono uppercase tracking-wide text-foreground/40">
          {title}
        </p>
        {data.length > 1 ? (
          <Sparkline data={data} height={56} />
        ) : (
          <p className="py-4 text-center text-[10px] font-mono uppercase text-foreground/30">
            Needs 2+ days
          </p>
        )}
      </CardContent>
    </Card>
  );
}
