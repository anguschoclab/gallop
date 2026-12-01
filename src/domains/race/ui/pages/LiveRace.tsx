import { notFound, useNavigate, useParams } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/shared/lib/cn";
import { useLiveRaceSimulation } from "@/domains/race/application/hooks/useLiveRaceSimulation";
import { RacePreShow } from "@/domains/race/ui/RacePreShow";
import { RaceBroadcast } from "@/domains/race/ui/RaceBroadcast";
import { useRacePageData } from "@/domains/race/application/hooks/useRacePageData";
import { useCommentaryFeed } from "@/domains/race/application/hooks/useCommentaryFeed";
import { useLeaderboardState } from "@/domains/race/application/hooks/useLeaderboardState";
import { useRacePhase, type RacePhase } from "@/domains/race/application/hooks/useRacePhase";
import { useRaceProgress } from "@/domains/race/application/hooks/useRaceProgress";
import { useInRunningSnapshots } from "@/domains/race/application/hooks/useInRunningSnapshots";
import { useStewardsInquiry } from "@/domains/race/application/hooks/useStewardsInquiry";
import { getCourseForRace } from "@/shared/data/tracks";
import { safeParseJson, raceProgressSchema } from "@/platform/persistence/storage/schemas";
import { preloadHorseSprites } from "@/domains/race/application/raceVisualHelpers";
import { ReplayPlayer } from "@/domains/race/ui/ReplayPlayer";

type DisplayPhase = "preshow" | "broadcast";

function toDisplayPhase(phase: RacePhase): DisplayPhase {
  return phase === "preshow" ? "preshow" : "broadcast";
}

function usePhaseTransition(phase: RacePhase) {
  const displayPhase = toDisplayPhase(phase);
  const [displayedGroup, setDisplayedGroup] = useState<DisplayPhase>(displayPhase);
  const [isExiting, setIsExiting] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (displayPhase === displayedGroup) {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      setIsExiting(false);
      return;
    }

    setIsExiting(true);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setDisplayedGroup(displayPhase);
      setIsExiting(false);
    }, 300);

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [displayPhase, displayedGroup]);

  return { displayedPhase: displayedGroup, isExiting };
}

function PhasePanel({
  children,
  isActive,
  isExiting,
  isEntering,
}: {
  children: React.ReactNode;
  isActive: boolean;
  isExiting: boolean;
  isEntering: boolean;
}) {
  if (!isActive && !isExiting && !isEntering) return null;
  const base = "absolute inset-0 transition-all duration-300";
  const active =
    isActive && !isExiting
      ? "opacity-100 translate-y-0"
      : isExiting
        ? "opacity-0 -translate-y-4"
        : "opacity-0 translate-y-4 pointer-events-none";
  return <div className={cn(base, active)}>{children}</div>;
}

function LiveRace() {
  const { raceId } = useParams({ from: "/race/$raceId" });
  const navigate = useNavigate();

  const {
    race,
    runners,
    raceWeather,
    resolveRaceWithImpacts: resolveRaceBase,
    narrativeRef,
    messageQueue,
    localHorseMap,
    runnerOdds,
    classBonus,
    calibratedPars,
    rngRef,
  } = useRacePageData(raceId);

  const triggerInquiry = useStewardsInquiry();

  const resolveRaceWithImpacts = useCallback(
    (
      raceId: string,
      result: { horseId: string; position: number; time: number }[],
      runners?: import("@/domains/race/simulation/types").RaceRunner[],
      factorLedgers?: Record<
        string,
        import("@/domains/race/simulation/factorLedger").RunnerFactorLedger
      >,
      snapshots?: import("@/domains/race/model/engine/raceSnapshotTypes").RaceSnapshot[],
    ) => {
      resolveRaceBase(raceId, result, runners, factorLedgers, snapshots);
      if (race) triggerInquiry(race, result);
    },
    [resolveRaceBase, triggerInquiry, race],
  );

  const course = race ? getCourseForRace(race) : undefined;

  const { phase, setPhase } = useRacePhase(!!race?.resolved);
  const { displayedPhase, isExiting } = usePhaseTransition(phase);

  const progressStorageKey = `race-sim-progress:${raceId}`;
  const [savedProgress, setSavedProgress] = useState<{
    simTime: number;
    paused: boolean;
    speed: number;
  }>({ simTime: 0, paused: false, speed: 1 });

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(progressStorageKey);
      if (!raw) return;
      const p = safeParseJson(raw, raceProgressSchema);
      if (!p) return;
      setSavedProgress(p);
    } catch {
      // noop — keep defaults
    }
  }, [progressStorageKey]);

  const onTick = useCallback(
    (sortedField: typeof runners, simTime: number, _silent: boolean) => {
      if (narrativeRef.current) {
        const newCommentary = narrativeRef.current.update(sortedField, simTime);
        if (newCommentary.length > 0) {
          messageQueue.current.push(...newCommentary);
        }
      }
    },
    [narrativeRef, messageQueue],
  );

  const {
    tick,
    speed,
    setSpeed,
    finished,
    paused,
    setPaused,
    simTime,
    simTimeRef,
    liveSplits,
    finalRunners,
  } = useLiveRaceSimulation({
      race,
      runners,
      resolveRaceWithImpacts,
      narrativeRef,
      messageQueue,
      rngRef,
      course,
      windKph: raceWeather?.windKph,
      windDirectionDeg: raceWeather?.windDirectionDeg,
      running: phase === "live",
      resumeAtSimTime: phase === "live" ? savedProgress.simTime : 0,
      initialPaused: savedProgress.paused,
      initialSpeed: savedProgress.speed,
      onTick,
    });

  const { analysisOpen, setAnalysisOpen, analysisRef } = useRaceProgress({
    raceId,
    phase,
    finished,
    simTime,
    paused,
    speed,
    tick,
  });

  useEffect(() => {
    if (finished && phase !== "review") setPhase("review");
  }, [finished, phase, setPhase]);

  useEffect(() => {
    if (phase !== "review") return;
    const el = analysisRef.current;
    if (!el) return;
    const trigger = el.querySelector<HTMLButtonElement>('[data-analysis-trigger="true"]');
    const id = window.setTimeout(() => {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      trigger?.focus({ preventScroll: true });
    }, 400);
    return () => window.clearTimeout(id);
  }, [phase, analysisRef]);

  const {
    announcement,
    commentary,
    subjectHorseId,
    lastUpdatedAt: commentaryUpdatedAt,
  } = useCommentaryFeed(messageQueue, finished);

  const {
    sorted,
    positionRank,
    filter,
    sortBy,
    minBeyer,
    setFilter,
    setSortBy,
    setMinBeyer,
    allFinished,
    anyFinished,
    hasTies,
    tiedHorseIds,
    lastUpdatedAt,
  } = useLeaderboardState(runners, race, classBonus, calibratedPars ?? {}, tick);

  const ownedRunnersTotal = runners.filter((r) => r.isPlayer);
  const defaultFollowTarget = ownedRunnersTotal.length > 0 ? ownedRunnersTotal[0].horseId : null;
  const [followTarget, setFollowTarget] = useState<string | null>(defaultFollowTarget);
  const [hideUntilAllFinished, setHideUntilAllFinished] = useState(false);
  const [showAllCards, setShowAllCards] = useState(false);

  const {
    snapshots,
    selectedSnapshot,
    setSelectedSnapshotId,
    takeSnapshot,
    clearSnapshots,
    isInspectorOpen,
    setIsInspectorOpen,
  } = useInRunningSnapshots();

  const handleTakeSnapshot = useCallback(() => {
    if (!race) return;
    takeSnapshot(runners, race.distance, simTimeRef.current, tick);
  }, [takeSnapshot, runners, race, simTimeRef, tick]);

  useEffect(() => {
    void preloadHorseSprites();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !finished) {
        e.preventDefault();
        setPaused((p: boolean) => !p);
      }
      if (!finished && !paused) {
        if (e.key === "1") setSpeed(1);
        if (e.key === "2") setSpeed(2);
        if (e.key === "4") setSpeed(4);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [finished, paused, setPaused, setSpeed]);

  if (!race) throw notFound();

  const navigateToRaces = () =>
    navigate({
      to: "/races",
      search: { grade: "all", country: "all", surface: "all", track: "all", owned: "all", q: "" },
    });

  return (
    <div className="broadcast min-h-screen text-white bg-broadcast-track relative">
      <PhasePanel
        isActive={displayedPhase === "preshow"}
        isExiting={isExiting && displayedPhase === "preshow"}
        isEntering={isExiting && toDisplayPhase(phase) === "preshow"}
      >
        <RacePreShow
          race={race}
          runners={runners.map((r) => ({
            horseId: r.horseId,
            name: r.name,
            silk: r.silk,
            owned: r.isPlayer,
          }))}
          runnerOdds={runnerOdds}
          onStart={() => setPhase("live")}
        />
      </PhasePanel>

      <PhasePanel
        isActive={displayedPhase === "broadcast"}
        isExiting={isExiting && displayedPhase === "broadcast"}
        isEntering={isExiting && toDisplayPhase(phase) === "broadcast"}
      >
        <RaceBroadcast
          race={race}
          runners={finalRunners ?? runners}
          raceWeather={raceWeather}
          simulation={{
            tick,
            phase,
            finished,
            paused,
            speed,
            simTimeRef,
          }}
          commentary={{
            commentary,
            subjectHorseId,
            announcement,
            lastUpdatedAt: commentaryUpdatedAt,
          }}
          leaderboard={{
            sorted,
            positionRank,
            runnerOdds,
            filter,
            sortBy,
            minBeyer,
            hasTies,
            tiedHorseIds,
            lastUpdatedAt,
            onFilterChange: setFilter,
            onSortByChange: setSortBy,
            onMinBeyerChange: setMinBeyer,
          }}
          controls={{
            onTogglePause: () => setPaused((p) => !p),
            onSetSpeed: setSpeed,
            onSetFollowTarget: setFollowTarget,
            onToggleHideResults: () => setHideUntilAllFinished((v: boolean) => !v),
            onShowAllCards: () => setShowAllCards(true),
            onNavigateBack: navigateToRaces,
            followTarget,
            hideUntilAllFinished,
            allFinished,
            anyFinished,
          }}
          analysis={{
            analysisOpen,
            setAnalysisOpen,
            analysisRef,
            liveSplits,
            calibratedPars: calibratedPars ?? {},
            localHorseMap,
          }}
          fieldDialog={{
            showAllCards,
            setShowAllCards,
          }}
          snapshots={{
            snapshots,
            selectedSnapshot,
            onSelectSnapshot: setSelectedSnapshotId,
            onTakeSnapshot: handleTakeSnapshot,
            onClearSnapshots: clearSnapshots,
            isInspectorOpen,
            setIsInspectorOpen,
          }}
        />
      </PhasePanel>

      {race.resolved && (
        <div className="p-6 max-w-4xl mx-auto">
          <ReplayPlayer raceId={race.id} />
        </div>
      )}
    </div>
  );
}

export default LiveRace;
