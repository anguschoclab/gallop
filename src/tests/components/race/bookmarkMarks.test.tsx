/**
 * bookmarkMarks.test.tsx — runners from bookmarked horses/stables are marked
 * in race surfaces, the same way bookmarked horses are marked elsewhere.
 * Leaderboard is the representative surface here.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { createElement, type ReactNode } from "react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...props }: { children?: ReactNode }) => createElement("a", props, children),
}));

import { Leaderboard } from "@/domains/race/ui/Leaderboard";
import { renderWithStore } from "@/test-utils/renderWithStore";
import { resetCache } from "@/platform/game/hooks/useBookmarks";
import type { Runner } from "@/domains/race/model/engine/runnerTypes";
import type { Horse } from "@/platform/game/types";
import { createTestNpcHorse } from "@/tests/helpers/createTestHorse";
import { makeNpcOwned } from "@/domains/horse/simulation/ownership";
import { asNpcStableId } from "@/shared/types/branded";

const STORAGE_KEY = "gallop.bookmarks.v1";

const makeRunner = (horse: Horse, overrides: Partial<Runner> = {}): Runner =>
  ({
    horseId: horse.id,
    name: horse.name,
    silk: "#fff",
    isPlayer: false,
    finishTime: 96,
    position: 1,
    velocity: 0,
    lane: 1,
    targetLane: 1,
    laneVelocity: 0,
    gate: 1,
    topSpeed: 10,
    accel: 1,
    staminaFactor: 1,
    noise: 0,
    affinityBonus: 0,
    runningStyle: "P",
    draftingHorseId: null,
    weight: 55,
    horse,
    ...overrides,
  }) as unknown as Runner;

function renderBoard(horses: Horse[]) {
  const runners = horses.map((h) => makeRunner(h));
  return renderWithStore(
    <Leaderboard
      sorted={runners.map((r) => ({ r, beyer: null }))}
      positionRank={new Map(runners.map((r, i) => [r.horseId, i + 1]))}
      runnerOdds={new Map()}
      filter="all"
      sortBy="position"
      minBeyer={0}
      onFilterChange={vi.fn()}
      onSortByChange={vi.fn()}
      onMinBeyerChange={vi.fn()}
    />,
  );
}

describe("Leaderboard — bookmarked runner marks", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetCache();
  });

  it("marks a runner whose horse is bookmarked", () => {
    const horse = createTestNpcHorse({ id: "h-bm" });
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([{ type: "horse", id: "h-bm", label: "Star", addedAt: 1 }]),
    );
    resetCache();

    const { getByTestId } = renderBoard([horse]);
    expect(getByTestId("horse-bookmark-h-bm")).toBeTruthy();
  });

  it("marks a runner whose stable is bookmarked", () => {
    const horse = createTestNpcHorse({
      id: "h-s1",
      ownership: makeNpcOwned(asNpcStableId("stable-rival")),
    });
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([{ type: "stable", id: "stable-rival", label: "Rival", addedAt: 1 }]),
    );
    resetCache();

    const { getByTestId } = renderBoard([horse]);
    expect(getByTestId("stable-bookmark-h-s1")).toBeTruthy();
  });

  it("does not mark an unbookmarked runner", () => {
    const horse = createTestNpcHorse({ id: "h-plain" });
    const { queryByTestId } = renderBoard([horse]);
    expect(queryByTestId("horse-bookmark-h-plain")).toBeNull();
    expect(queryByTestId("stable-bookmark-h-plain")).toBeNull();
  });
});
