import { Link } from "@tanstack/react-router";
import { Button } from "@/shared/ui/button";
import { PaceGraph } from "@/domains/race/ui/PaceGraph";
import { PaceMap } from "@/domains/race/ui/PaceMap";
import { SpeedBreakdownChart } from "@/domains/race/ui/SpeedBreakdownChart";
import { JockeyReportPanel } from "@/domains/race/ui/JockeyReportPanel";
import { RunnerMoodFace } from "@/domains/race/ui/RunnerMoodFace";
import {
  TacticalAnalysisPanel,
  type JockeyInsightEntry,
} from "@/domains/race/ui/TacticalAnalysisPanel";
import { RaceDecisionLog } from "@/domains/race/ui/RaceDecisionLog";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/shared/ui/collapsible";
import { RaceVerdictBar } from "@/domains/race/ui/RaceVerdictBar";
import { RaceTimeDisplay } from "@/domains/race/ui/RaceTimeDisplay";
import { PRIZE_SPLIT, GRADED_PRIZE_SPLIT } from "@/domains/market/model/economicConstants";
import {
  MOOD_FACE_RESULT_OVERLAY_SIZE,
  MOOD_TOOLTIP_OVERLAY_CLASS,
} from "@/shared/constants/runnerConditionThresholds";
import { Trophy, ChevronRight, ChevronDown } from "lucide-react";
import { cn } from "@/shared/lib/cn";
import { useGame } from "@/platform/game/store";
import {
  generateRaceVerdict,
  compareFinishOrder,
  getStrategyInsights,
  makePlayerOwned,
  makeUnowned,
  venuePayoutMultiplier,
  formatCurrency,
  type RaceSnapshot,
  type PaceSnapshot,
  type Runner,
  type RaceRunner,
  type SectionalSplit,
  type RunnerFactorLedger,
} from "@/domains/race/application/raceResultService";
import { Hint } from "@/shared/ui/Hint";
import { Badge } from "@/shared/ui/badge";
import type { StewardsInquiry } from "@/domains/stewards/model/stewardTypes";
import { formatInquiryOutcome } from "@/domains/stewards/model/stewardTypes";
import { computeCrowdSize } from "@/domains/race/model/crowdSize";
import { BookmarkMarks } from "@/domains/bookmarks/ui/BookmarkMarks";

/**
 * Props for the ResultOverlay component.
 */
interface ResultOverlayProps {
  /** The race metadata (name, purse, optional sectionals/distance). */
  race: {
    id?: string;
    name: string;
    purse: number;
    graded?: { track?: string; trackId?: string } | undefined;
    trackId?: string;
    sectionalSplits?: SectionalSplit[];
    distance?: number;
    snapshots?: RaceSnapshot[];
    paceSnapshots?: PaceSnapshot[];
    inquiries?: StewardsInquiry[];
  };
  /** List of runners with their finish times and details. */
  runners: Runner[];
  /** Callback to close the overlay. */
  onClose: () => void;
  /** When true, hides finish order until all runners have crossed the line. */
  hideResults?: boolean;
}

/**
 * Component to display the final race results in a modal overlay.
 * Redesigned for the "Stable Ledger" aesthetic.
 */
export function ResultOverlay({ race, runners, onClose, hideResults }: ResultOverlayProps) {
  const prizeSplit = race.graded ? GRADED_PRIZE_SPLIT : PRIZE_SPLIT;
  const venueMultiplier = venuePayoutMultiplier(race);
  const venueUpliftPct = Math.round((venueMultiplier - 1) * 100);
  const crowd = computeCrowdSize(
    race.purse,
    runners.map((r) => ({ fanCount: r.horse?.fanCount, jockeyFame: r.jockey?.fame })),
  );
  const ordered = [...runners].sort(compareFinishOrder);
  const finishedCount = runners.filter((r) => r.finishTime !== null).length;
  const allFinished = finishedCount === runners.length;
  const showWaiting = hideResults && !allFinished;

  const npcAIManager = useGame((s) => s.npcAIManager);

  const fieldLedgers = new Map<string, RunnerFactorLedger>();
  for (const r of ordered) {
    if (r.finalizedLedger) {
      fieldLedgers.set(r.horseId, r.finalizedLedger);
    }
  }

  const stewardsLabel = (r: Runner): string | null => {
    const inquiry = race.inquiries?.find((i) => i.accusedHorseId === r.horseId);
    if (inquiry) {
      return inquiry.outcome ? formatInquiryOutcome(inquiry.outcome) : "Inquiry";
    }
    const entry = race.id ? r.horse?.raceHistory?.find((e) => e.raceId === race.id) : undefined;
    if (entry?.stewardsOutcome) return formatInquiryOutcome(entry.stewardsOutcome);
    if (entry?.stewardsType) return "Inquiry";
    return null;
  };

  const tacticalRunners: RaceRunner[] = ordered.map((r) => ({
    horseId: r.horseId,
    name: r.name,
    silk: r.silk,
    ownership: r.isPlayer ? makePlayerOwned() : makeUnowned(),
    jockeyId: r.jockey?.id ?? "",
    jockeyName: r.jockeyName ?? r.jockey?.person.biography.displayName ?? "",
    gate: r.gate,
    lane: r.lane,
    runningStyle: r.runningStyle,
    jockeyInstructions: r.jockeyInstructions,
  }));

  const hasTacticalData = tacticalRunners.some((r) => r.runningStyle || r.jockeyInstructions);

  const jockeyInsights: JockeyInsightEntry[] = [];
  for (const runner of ordered) {
    const jockeyId = runner.jockey?.id;
    if (!jockeyId) continue;
    const stableId = Object.keys(npcAIManager?.stableStates ?? {}).find((sid) => {
      const state = npcAIManager!.stableStates[sid];
      return state.jockeyStrategyAI;
    });
    if (!stableId) continue;
    const aiState = npcAIManager!.stableStates[stableId].jockeyStrategyAI!;
    const insights = getStrategyInsights(aiState, stableId);
    jockeyInsights.push({
      jockeyId,
      jockeyName: runner.jockeyName ?? runner.jockey?.person.biography.displayName ?? "",
      insights: insights.totalRaces > 0 ? insights : null,
    });
  }

  return (
    <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-in fade-in duration-300">
      <div className="bg-slate-900 border-2 border-primary/20 shadow-[0_0_50px_color-mix(in oklab, black 80%, transparent)] max-w-3xl w-full overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-6 bg-black/40 border-b border-white/5 flex items-center justify-between">
          <div className="space-y-1">
            <div className="text-[10px] font-black uppercase text-primary/40 tracking-wide">
              Official Resolution
            </div>
            <h2 className="text-2xl font-black text-foreground uppercase tracking-tight font-[family-name:var(--font-display)]">
              {race.name}
            </h2>
            {venueUpliftPct !== 0 && (
              <Hint
                content={"Payouts are scaled by the prestige of the racecourse staging this race."}
              >
                <div className="font-mono text-[10px] uppercase tracking-wide text-foreground/40">
                  Course prestige {venueUpliftPct > 0 ? "+" : ""}
                  {venueUpliftPct}% on earnings
                </div>
              </Hint>
            )}
            <Hint
              content={
                "Estimated attendance — driven by the purse and the star power of the runners (horse fan counts and jockey fame)."
              }
            >
              <div className="font-mono text-[10px] uppercase tracking-wide text-foreground/40">
                Crowd ~{crowd.toLocaleString("en-US")}
              </div>
            </Hint>
          </div>
          <Trophy className="h-8 w-8 text-primary opacity-20" />
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-4">
          {showWaiting ? (
            <div className="flex flex-col items-center justify-center py-12 gap-4 text-center">
              <div className="font-mono text-[10px] uppercase tracking-wide text-primary/40">
                Awaiting Runners
              </div>
              <div className="text-4xl font-black text-foreground tabular-nums">
                {finishedCount} / {runners.length}
              </div>
              <div className="text-xs text-foreground/40 font-mono uppercase tracking-wide">
                horses finished
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-12 px-4 py-2 border-b border-white/5 font-mono text-[9px] uppercase font-black text-foreground/20 tracking-wide">
                <div className="col-span-1">P</div>
                <div className="col-span-1">Gate</div>
                <div className="col-span-4">Horse / Jockey</div>
                <div className="col-span-2 text-right">Time</div>
                <div className="col-span-2 text-right">Stewards</div>
                <div className="col-span-2 text-right">Earnings</div>
              </div>

              <div className="divide-y divide-white/5">
                {ordered.map((r, i) => {
                  const prize =
                    i < prizeSplit.length
                      ? Math.round(Math.round(race.purse * prizeSplit[i]) * venueMultiplier)
                      : 0;
                  const verdict = r.finalizedLedger
                    ? generateRaceVerdict(r, i + 1, ordered, r.finalizedLedger, fieldLedgers)
                    : null;

                  return (
                    <div
                      key={r.horseId}
                      className="group py-4 px-4 hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="grid grid-cols-12 items-center gap-4">
                        <div className="col-span-1">
                          <span
                            className={cn(
                              "h-6 w-6 rounded-full flex items-center justify-center font-mono font-black text-[10px] tabular-nums",
                              i === 0
                                ? "bg-fame text-slate-950 shadow-[0_0_10px_var(--gold-muted)]"
                                : "bg-black/40 text-foreground/40",
                            )}
                          >
                            {i + 1}
                          </span>
                        </div>

                        <div className="col-span-1">
                          <span className="font-mono text-[10px] text-foreground/30 tabular-nums">
                            {typeof r.gate === "number" ? `G${r.gate}` : "—"}
                          </span>
                        </div>

                        <div className="col-span-4 space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            {r.finalMood && (
                              <RunnerMoodFace
                                mood={r.finalMood}
                                horseName={r.name}
                                size={MOOD_FACE_RESULT_OVERLAY_SIZE}
                                tooltipClassName={MOOD_TOOLTIP_OVERLAY_CLASS}
                              />
                            )}
                            <Link
                              to="/stable/$horseId"
                              params={{ horseId: r.horseId }}
                              className={cn(
                                "block font-bold uppercase tracking-tight truncate hover:text-primary transition-colors",
                                r.isPlayer ? "text-success" : "text-foreground/80",
                              )}
                            >
                              {r.name}
                            </Link>
                            {r.dnfReason && (
                              <Badge
                                variant="outline"
                                className="border-red-600/60 text-red-500 uppercase text-[9px] px-1 py-0"
                              >
                                {r.dnfReason === "brought_down"
                                  ? "Brought Down"
                                  : r.dnfReason === "pulled_up"
                                    ? "Pulled Up"
                                    : r.dnfReason}
                              </Badge>
                            )}
                            <BookmarkMarks runner={r} />
                          </div>
                          <Link
                            to="/jockey/$jockeyId"
                            params={{ jockeyId: r.jockey?.id || "" }}
                            className="text-[9px] font-mono text-foreground/40 uppercase tracking-tighter hover:text-blue-400 transition-colors flex items-center gap-1"
                          >
                            Rider: {r.jockeyName} <ChevronRight className="h-2 w-2" />
                          </Link>
                        </div>

                        <div className="col-span-2 text-right">
                          <RaceTimeDisplay
                            seconds={r.finishTime}
                            distance={race.distance}
                            className="font-mono text-xs text-foreground/60"
                          />
                        </div>

                        <div className="col-span-2 text-right">
                          {(() => {
                            const label = stewardsLabel(r);
                            return label ? (
                              <Badge variant="outline" className="text-[9px] px-1 py-0">
                                {label}
                              </Badge>
                            ) : (
                              <span className="font-mono text-[10px] text-foreground/20">—</span>
                            );
                          })()}
                        </div>

                        <div className="col-span-2 text-right">
                          {prize > 0 && (
                            <span
                              className={cn(
                                "font-mono font-black text-sm tabular-nums tracking-tighter",
                                r.isPlayer
                                  ? "text-success shadow-[0_0_8px_color-mix(in oklab, var(--success) 20%, transparent)]"
                                  : "text-foreground/20",
                              )}
                            >
                              {formatCurrency(prize)}
                            </span>
                          )}
                        </div>
                      </div>

                      {verdict && <RaceVerdictBar verdict={verdict} />}

                      {r.distanceMod !== undefined && r.distanceStaminaMul !== undefined && (
                        <Collapsible className="mt-2 ml-10">
                          <CollapsibleTrigger className="flex items-center gap-1 text-[9px] font-mono uppercase tracking-wide text-primary/40 hover:text-primary transition-colors">
                            <ChevronDown className="h-2.5 w-2.5" />
                            Distance Scaling
                          </CollapsibleTrigger>
                          <CollapsibleContent>
                            <div className="mt-2 p-3 bg-black/30 border border-white/5 grid grid-cols-3 gap-x-4 gap-y-2 text-[9px] font-mono">
                              <div>
                                <span className="text-foreground/20 uppercase">Pref:</span>{" "}
                                <span className="text-foreground/60 tabular-nums">
                                  {r.preferredDistance}m
                                </span>
                              </div>
                              <div>
                                <span className="text-foreground/20 uppercase">Race:</span>{" "}
                                <span className="text-foreground/60 tabular-nums">
                                  {race.distance}m
                                </span>
                              </div>
                              <div>
                                <span className="text-foreground/20 uppercase">Ratio:</span>{" "}
                                <span className="text-foreground/60 tabular-nums">
                                  {r.distanceRatio?.toFixed(2)}
                                </span>
                              </div>
                              <div>
                                <span className="text-foreground/20 uppercase">Dev:</span>{" "}
                                <span className="text-foreground/60 tabular-nums">
                                  {r.distanceDeviation?.toFixed(2)}
                                </span>
                              </div>
                              <div>
                                <span className="text-foreground/20 uppercase">Spd Mod:</span>{" "}
                                <span
                                  className={cn(
                                    "tabular-nums font-bold",
                                    r.distanceMod < 1 ? "text-red-400/70" : "text-foreground/60",
                                  )}
                                >
                                  ×{r.distanceMod.toFixed(3)}
                                </span>
                              </div>
                              <div>
                                <span className="text-foreground/20 uppercase">Sta Mul:</span>{" "}
                                <span
                                  className={cn(
                                    "tabular-nums font-bold",
                                    r.distanceStaminaMul > 1
                                      ? "text-amber-400/70"
                                      : "text-foreground/60",
                                  )}
                                >
                                  ×{r.distanceStaminaMul.toFixed(3)}
                                </span>
                              </div>
                            </div>
                          </CollapsibleContent>
                        </Collapsible>
                      )}

                      {r.finalMood && (
                        <Collapsible className="mt-2 ml-10">
                          <CollapsibleTrigger className="flex items-center gap-1 text-[9px] font-mono uppercase tracking-wide text-primary/40 hover:text-primary transition-colors">
                            <ChevronDown className="h-2.5 w-2.5" />
                            Mood Breakdown
                          </CollapsibleTrigger>
                          <CollapsibleContent>
                            <div className="mt-2 p-3 bg-black/30 border border-white/5 space-y-2">
                              <div className="text-[10px] font-black uppercase tracking-wide text-foreground/60">
                                {r.finalMood.label} · {r.finalMood.score}/100
                              </div>
                              <ul className="space-y-1">
                                {r.finalMood.signals.map((s) => (
                                  <li
                                    key={s.label}
                                    className="text-[10px] text-foreground/50 leading-relaxed"
                                  >
                                    {s.label}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </CollapsibleContent>
                        </Collapsible>
                      )}
                    </div>
                  );
                })}
              </div>

              {race.sectionalSplits && race.sectionalSplits.length > 0 && (
                <div className="pt-4 border-t border-white/5 space-y-3">
                  <div className="text-[10px] font-black uppercase text-primary/40 tracking-wide">
                    Pace / Position Graph
                  </div>
                  <PaceGraph
                    splits={race.sectionalSplits}
                    runners={ordered.map((r) => ({
                      horseId: r.horseId,
                      name: r.name,
                      silk: r.silk,
                      owned: r.isPlayer,
                    }))}
                    distance={race.distance}
                  />
                  {race.snapshots && race.snapshots.length > 0 && (
                    <SpeedBreakdownChart
                      snapshots={race.snapshots}
                      runners={ordered.map((r) => ({
                        horseId: r.horseId,
                        name: r.name,
                        silk: r.silk,
                        owned: r.isPlayer,
                      }))}
                      distance={race.distance ?? 0}
                    />
                  )}
                  {race.paceSnapshots && race.paceSnapshots.length > 0 && (
                    <PaceMap
                      snapshots={race.paceSnapshots}
                      runners={ordered.map((r) => ({
                        horseId: r.horseId,
                        name: r.name,
                        silk: r.silk,
                        owned: r.isPlayer,
                      }))}
                    />
                  )}
                </div>
              )}

              {ordered.some((r) => r.isPlayer && r.finishTime !== null) && (
                <div className="pt-4 border-t border-white/5">
                  <JockeyReportPanel
                    runners={ordered}
                    ordered={ordered}
                    sectionalSplits={race.sectionalSplits}
                  />
                </div>
              )}

              {hasTacticalData && (
                <div className="pt-4 border-t border-white/5">
                  <Collapsible defaultOpen={false}>
                    <CollapsibleTrigger className="flex items-center gap-1 text-[10px] font-black uppercase text-cyan-400/60 tracking-wide hover:text-cyan-400 transition-colors">
                      <ChevronDown className="h-3 w-3" />
                      Tactical Analysis
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <div className="mt-3">
                        <TacticalAnalysisPanel
                          runners={tacticalRunners}
                          insights={jockeyInsights.length > 0 ? jockeyInsights : undefined}
                        />
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                </div>
              )}

              {race.snapshots && race.snapshots.length > 0 && allFinished && (
                <div className="pt-4 border-t border-white/5">
                  <Collapsible defaultOpen={false}>
                    <CollapsibleTrigger className="flex items-center gap-1 text-[10px] font-black uppercase text-purple-400/60 tracking-wide hover:text-purple-400 transition-colors">
                      <ChevronDown className="h-3 w-3" />
                      AI Decision Log
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <div className="mt-3">
                        <RaceDecisionLog
                          snapshots={race.snapshots}
                          runners={ordered.map((r) => ({
                            horseId: r.horseId,
                            name: r.name,
                            owned: r.isPlayer,
                            runningStyle: r.runningStyle,
                          }))}
                          distance={race.distance ?? 0}
                        />
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                </div>
              )}
            </>
          )}
        </div>

        <div className="p-6 bg-black/40 border-t border-white/5">
          <Button
            onClick={onClose}
            className="w-full h-12 bg-primary hover:bg-accent-bright text-slate-950 font-black uppercase tracking-wide text-xs rounded-none shadow-lg"
          >
            Dismiss Records
          </Button>
        </div>
      </div>
    </div>
  );
}
