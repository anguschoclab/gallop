import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { Badge } from "@/shared/ui/badge";
import { RaceTimeDisplay } from "@/domains/race/ui/RaceTimeDisplay";
import {
  REAL_WORLD_RECORDS,
  getTripCategory,
  type TripCategory,
} from "@/shared/data/realWorldRecords";
import { useImportedRealWorld } from "@/platform/persistence/storage/importedRealWorldService";
import {
  runsForHorse,
  computeHorseBenchmarkStanding,
  type BenchmarkMatchupRow,
} from "@/domains/history/application/historyFacade";
import { useGameWithShallow } from "@/platform/game/store";
import type { GameState } from "@/platform/game/types";
import type { Race } from "@/domains/race/application/raceFacade";
import { cn } from "@/shared/lib/cn";
import { Hint } from "@/shared/ui/Hint";

interface HorseBenchmarkDialogProps {
  horseId: string;
  horseName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type SortOption = "rank" | "curated" | "distance";
type SurfaceFilter = "all" | "Turf" | "Dirt";
type TripFilter = "all" | TripCategory;

/**
 * Compares one horse's recorded times against the curated real-world benchmark
 * times, matching each benchmark to that horse's best comparable run and
 * calculating an at-a-glance field rank and percentile standing.
 */
export function HorseBenchmarkDialog({
  horseId,
  horseName,
  open,
  onOpenChange,
}: HorseBenchmarkDialogProps) {
  const allRaces = useGameWithShallow((s: GameState) => s.races ?? []);
  const horsesRecord = useGameWithShallow((s: GameState) => s.horses ?? {});
  const [sortBy, setSortBy] = useState<SortOption>("rank");
  const [surfaceFilter, setSurfaceFilter] = useState<SurfaceFilter>("all");
  const [tripFilter, setTripFilter] = useState<TripFilter>("all");
  const [compareId, setCompareId] = useState<string>("");

  const raceList = useMemo(
    () => (Array.isArray(allRaces) ? allRaces : Object.values(allRaces ?? {})) as Race[],
    [allRaces],
  );

  const runs = useMemo(() => runsForHorse(raceList, horseId), [raceList, horseId]);

  const imported = useImportedRealWorld();
  const benchmarks = useMemo(
    () => [...REAL_WORLD_RECORDS, ...imported.records],
    [imported.records],
  );
  const standing = useMemo(
    () => computeHorseBenchmarkStanding(runs, benchmarks),
    [runs, benchmarks],
  );
  const best = runs[0];

  const compareHorse = compareId ? horsesRecord[compareId] : undefined;
  const compareName = compareHorse?.name ?? "";
  const compareRuns = useMemo(
    () => (compareId ? runsForHorse(raceList, compareId) : []),
    [raceList, compareId],
  );
  const compareStanding = useMemo(
    () => (compareRuns.length > 0 ? computeHorseBenchmarkStanding(compareRuns, benchmarks) : null),
    [compareRuns, benchmarks],
  );
  const compareRowsByBenchmark = useMemo(() => {
    const map = new Map<string, BenchmarkMatchupRow>();
    for (const row of compareStanding?.rows ?? []) map.set(row.benchmark.id, row);
    return map;
  }, [compareStanding]);

  const compareOptions = useMemo(
    () =>
      Object.values(horsesRecord)
        .filter((h) => h.id !== horseId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [horsesRecord, horseId],
  );

  const displayedRows = useMemo(() => {
    let list: BenchmarkMatchupRow[] = standing.rows;
    if (surfaceFilter !== "all") {
      list = list.filter((r) => r.benchmark.surface === surfaceFilter);
    }
    if (tripFilter !== "all") {
      list = list.filter((r) => getTripCategory(r.benchmark.distanceMeters) === tripFilter);
    }
    if (sortBy === "curated") {
      return [...list].sort((a, b) => {
        const ia = benchmarks.findIndex((x) => x.id === a.benchmark.id);
        const ib = benchmarks.findIndex((x) => x.id === b.benchmark.id);
        return ia - ib;
      });
    }
    if (sortBy === "distance") {
      return [...list].sort((a, b) => a.benchmark.distanceMeters - b.benchmark.distanceMeters);
    }
    // Default: rank (best delta advantage first)
    return [...list].sort((a, b) => a.rank - b.rank);
  }, [standing.rows, surfaceFilter, tripFilter, sortBy, benchmarks]);

  const tierBadgeClass = useMemo(() => {
    switch (standing.tier.variant) {
      case "gold":
        return "bg-amber-500/20 text-amber-300 border-amber-500/40";
      case "amber":
        return "bg-yellow-500/20 text-yellow-300 border-yellow-500/40";
      case "emerald":
        return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
      case "slate":
        return "bg-slate-700/40 text-slate-300 border-slate-600/40";
      default:
        return "bg-white/5 text-muted-foreground border-white/10";
    }
  }, [standing.tier.variant]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto w-[95vw]">
        <DialogHeader>
          <DialogTitle className="font-[family-name:var(--font-display)] uppercase tracking-widest text-sm text-primary">
            {horseName} vs reference times
          </DialogTitle>
        </DialogHeader>

        {runs.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No recorded race times for this horse yet.
          </p>
        ) : (
          <div className="space-y-3">
            {/* At-a-glance KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="border border-white/5 bg-slate-900/60 p-2.5 rounded flex flex-col justify-between">
                <div className="text-[10px] font-mono uppercase tracking-wide text-foreground/50">
                  Field Rank
                </div>
                <div className="font-mono text-lg font-bold text-foreground my-0.5">
                  #{standing.rank}
                  <span className="text-xs text-foreground/30"> / {standing.fieldSize}</span>
                </div>
                <Badge
                  variant="outline"
                  className={cn("text-[9px] w-fit font-mono tracking-wider", tierBadgeClass)}
                >
                  {standing.tier.label}
                </Badge>
              </div>

              <div className="border border-white/5 bg-slate-900/60 p-2.5 rounded flex flex-col justify-between">
                <div className="text-[10px] font-mono uppercase tracking-wide text-foreground/50">
                  Field Percentile
                </div>
                <div className="font-mono text-lg font-bold text-foreground my-0.5">
                  {standing.percentile}%
                  <span className="text-xs text-foreground/40 font-normal">
                    {" "}
                    · Top {standing.topPercentile}%
                  </span>
                </div>
                <div
                  className="relative h-1.5 w-full bg-white/10 rounded-full overflow-hidden"
                  role="meter"
                  aria-valuenow={standing.percentile}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Field percentile: ${standing.percentile}%`}
                >
                  <div
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-amber-500 to-amber-300 transition-all"
                    style={{ width: `${standing.percentile}%` }}
                  />
                </div>
              </div>

              <div className="border border-white/5 bg-slate-900/60 p-2.5 rounded flex flex-col justify-between">
                <div className="text-[10px] font-mono uppercase tracking-wide text-foreground/50">
                  Outpaced
                </div>
                <div className="font-mono text-lg font-bold text-foreground my-0.5">
                  {standing.outpacedCount}
                  <span className="text-xs text-foreground/30"> / {standing.totalBenchmarks}</span>
                </div>
                <div className="text-[10px] font-mono text-foreground/50">
                  {standing.surfaceBreakdown.Turf.outpaced}/{standing.surfaceBreakdown.Turf.total}{" "}
                  Turf · {standing.surfaceBreakdown.Dirt.outpaced}/
                  {standing.surfaceBreakdown.Dirt.total} Dirt
                </div>
              </div>

              <div className="border border-white/5 bg-slate-900/60 p-2.5 rounded flex flex-col justify-between">
                <Hint content="Average of the gap to every reference time below: how much faster (positive) or slower (negative) this horse's best comparable run is than the real-world benchmarks, per mile.">
                  <div className="text-[10px] font-mono uppercase tracking-wide text-foreground/50 cursor-help">
                    Avg Pace Delta
                  </div>
                </Hint>
                <div
                  className={cn(
                    "font-mono text-lg font-bold my-0.5",
                    standing.averageDeltaPct >= 0 ? "text-emerald-400" : "text-rose-400",
                  )}
                >
                  {standing.averageDeltaPct >= 0 ? "+" : ""}
                  {standing.averageDeltaPct.toFixed(2)}%
                </div>
                <div className="text-[10px] font-mono text-foreground/40">
                  {standing.averageDeltaPct >= 0 ? "Pace advantage" : "Pace deficit"}
                </div>
              </div>
            </div>

            {/* Career Best Pace Summary */}
            <div className="flex items-center justify-between gap-2 rounded border border-white/10 bg-slate-900/40 px-3 py-2 text-xs">
              <Hint content="This horse's fastest run on record, converted to per-mile pace. It is the comparison used wherever no run at a similar trip and surface exists.">
                <span className="text-muted-foreground cursor-help">
                  Career best pace ·{" "}
                  <span className="text-foreground">
                    {best.raceName} ({best.distance}m)
                  </span>
                </span>
              </Hint>
              <RaceTimeDisplay
                seconds={best.seconds}
                distance={best.distance}
                primary="perMile"
                className="text-xs shrink-0"
              />
            </div>

            {/* Second-horse comparison selector */}
            <div className="flex flex-wrap items-center gap-2 rounded border border-white/10 bg-slate-900/40 px-3 py-2 text-xs">
              <label
                htmlFor="benchmark-compare-select"
                className="text-muted-foreground font-mono uppercase text-[10px] tracking-wide"
              >
                Compare with
              </label>
              <select
                id="benchmark-compare-select"
                value={compareId}
                onChange={(e) => setCompareId(e.target.value)}
                className="rounded border border-white/10 bg-slate-900 px-2 py-1 text-xs text-foreground"
              >
                <option value="">— None —</option>
                {compareOptions.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
              {compareId && compareRuns.length === 0 && (
                <span className="text-muted-foreground italic">
                  {compareName} has no recorded times yet.
                </span>
              )}
              {compareStanding && (
                <span className="ml-auto font-mono text-[10px] text-foreground/60">
                  Avg pace delta · {horseName}:{" "}
                  <span
                    className={standing.averageDeltaPct >= 0 ? "text-emerald-400" : "text-rose-400"}
                  >
                    {standing.averageDeltaPct >= 0 ? "+" : ""}
                    {standing.averageDeltaPct.toFixed(2)}%
                  </span>{" "}
                  vs {compareName}:{" "}
                  <span
                    className={
                      compareStanding.averageDeltaPct >= 0 ? "text-emerald-400" : "text-rose-400"
                    }
                  >
                    {compareStanding.averageDeltaPct >= 0 ? "+" : ""}
                    {compareStanding.averageDeltaPct.toFixed(2)}%
                  </span>{" "}
                  ·{" "}
                  {standing.averageDeltaPct >= compareStanding.averageDeltaPct
                    ? `${horseName} leads`
                    : `${compareName} leads`}
                </span>
              )}
            </div>

            {/* Filters & Sorting Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-mono text-muted-foreground">Surface:</span>
                {(["all", "Turf", "Dirt"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSurfaceFilter(s)}
                    className={cn(
                      "px-2 py-0.5 rounded text-[10px] font-mono uppercase transition-colors",
                      surfaceFilter === s
                        ? "bg-primary text-primary-foreground font-bold"
                        : "bg-white/5 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {s === "all" ? `All (${standing.totalBenchmarks})` : s}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-mono text-muted-foreground">Trip:</span>
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "sprint", label: "Sprint" },
                    { id: "mile", label: "Mile" },
                    { id: "route", label: "Route" },
                    { id: "staying", label: "Staying" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTripFilter(t.id)}
                    className={cn(
                      "px-2 py-0.5 rounded text-[10px] font-mono uppercase transition-colors",
                      tripFilter === t.id
                        ? "bg-primary text-primary-foreground font-bold"
                        : "bg-white/5 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground">
                <span>Sort:</span>
                {(
                  [
                    { id: "rank", label: "Rank" },
                    { id: "curated", label: "Curated" },
                    { id: "distance", label: "Distance" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSortBy(opt.id)}
                    className={cn(
                      "px-2 py-0.5 rounded uppercase transition-colors",
                      sortBy === opt.id
                        ? "bg-white/15 text-foreground font-bold"
                        : "hover:text-foreground bg-white/5",
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Benchmark Table */}
            <div className="rounded border border-white/5 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase tracking-wide font-mono text-foreground/50">
                    <th scope="col" className="px-2 py-2 text-center w-8">
                      #
                    </th>
                    <th scope="col" className="px-3 py-2 text-left">
                      Benchmark
                    </th>
                    <th scope="col" className="px-3 py-2 text-right">
                      <Hint content="The reference horse's real-world time for that trip, shown per mile. This is the mark the horse's own pace is measured against.">
                        <span className="cursor-help">Their / mi</span>
                      </Hint>
                    </th>
                    <th scope="col" className="px-3 py-2 text-right">
                      <Hint
                        content={`This horse's best run at a similar trip and surface, per mile. Where nothing similar exists, its career best pace is used instead.`}
                      >
                        <span className="cursor-help">{horseName} / mi</span>
                      </Hint>
                    </th>
                    {compareStanding && (
                      <th scope="col" className="px-3 py-2 text-right">
                        {compareName} / mi
                      </th>
                    )}
                    <th scope="col" className="px-2 py-2 text-center">
                      Standing
                    </th>
                    <th scope="col" className="px-3 py-2 text-right">
                      Delta
                    </th>
                    {compareStanding && (
                      <th scope="col" className="px-3 py-2 text-right">
                        Head-to-head
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {displayedRows.map(
                    ({ benchmark, benchmarkPerMile, match, exact, deltaPct, rank }) => {
                      const cmp = compareRowsByBenchmark.get(benchmark.id);
                      const h2hPct =
                        match && cmp?.match
                          ? ((cmp.match.perMile - match.perMile) / cmp.match.perMile) * 100
                          : undefined;
                      return (
                        <tr key={benchmark.id} className="hover:bg-white/[0.02]">
                          <td className="px-2 py-2 text-center font-mono text-[10px] text-foreground/40">
                            #{rank}
                          </td>
                          <td className="px-3 py-2">
                            <div className="text-foreground">{benchmark.horse}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {benchmark.race} · {benchmark.distanceMeters}m {benchmark.surface}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <RaceTimeDisplay
                              seconds={benchmark.seconds}
                              distance={benchmark.distanceMeters}
                              primary="perMile"
                              className="text-xs"
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            {match ? (
                              <div className="space-y-0.5">
                                <RaceTimeDisplay
                                  seconds={match.seconds}
                                  distance={match.distance}
                                  primary="perMile"
                                  className="text-xs"
                                />
                                <div className="text-[10px] text-muted-foreground">
                                  {exact ? `${match.distance}m` : `best run · ${match.distance}m`}
                                </div>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                          {compareStanding && (
                            <td className="px-3 py-2 text-right">
                              {cmp?.match ? (
                                <div className="space-y-0.5">
                                  <RaceTimeDisplay
                                    seconds={cmp.match.seconds}
                                    distance={cmp.match.distance}
                                    primary="perMile"
                                    className="text-xs"
                                  />
                                  <div className="text-[10px] text-muted-foreground">
                                    {cmp.exact
                                      ? `${cmp.match.distance}m`
                                      : `best run · ${cmp.match.distance}m`}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                          )}
                          <td className="px-2 py-2 text-center">
                            {deltaPct === undefined ? (
                              <span className="text-muted-foreground">—</span>
                            ) : deltaPct > 0 ? (
                              <Badge
                                variant="outline"
                                className="text-[9px] bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                              >
                                Ahead
                              </Badge>
                            ) : deltaPct < 0 ? (
                              <Badge
                                variant="outline"
                                className="text-[9px] bg-rose-500/10 text-rose-400 border-rose-500/30"
                              >
                                Behind
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="text-[9px] bg-amber-500/10 text-amber-400 border-amber-500/30"
                              >
                                Tied
                              </Badge>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {deltaPct === undefined ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              <Badge
                                variant={deltaPct >= 0 ? "default" : "secondary"}
                                className={cn(
                                  "text-[10px] font-mono",
                                  deltaPct >= 0
                                    ? "bg-emerald-600 text-white"
                                    : "bg-slate-800 text-muted-foreground",
                                )}
                              >
                                {deltaPct >= 0 ? "+" : ""}
                                {deltaPct.toFixed(2)}%
                              </Badge>
                            )}
                          </td>
                          {compareStanding && (
                            <td className="px-3 py-2 text-right">
                              {h2hPct === undefined ? (
                                <span className="text-muted-foreground">—</span>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "text-[10px] font-mono",
                                    h2hPct > 0
                                      ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                                      : h2hPct < 0
                                        ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                                        : "bg-amber-500/10 text-amber-400 border-amber-500/30",
                                  )}
                                  title={
                                    h2hPct > 0
                                      ? `${horseName} faster per mile than ${compareName}`
                                      : h2hPct < 0
                                        ? `${compareName} faster per mile than ${horseName}`
                                        : "Identical pace"
                                  }
                                >
                                  {h2hPct >= 0 ? "+" : ""}
                                  {h2hPct.toFixed(2)}%
                                </Badge>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    },
                  )}
                </tbody>
              </table>
            </div>

            <p className="text-[11px] italic text-muted-foreground">
              Positive delta means {horseName} ran faster per mile than the benchmark. Field rank
              reflects standing in a {benchmarks.length + 1}-runner field ({benchmarks.length}{" "}
              benchmarks + {horseName}). Where no comparable trip and surface exists, the
              horse&apos;s career best pace is used.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
