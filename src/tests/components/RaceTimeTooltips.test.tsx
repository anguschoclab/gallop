/**
 * Best-time and average-time tooltips must say what the number is measured
 * against, not just repeat the number.
 */

import "@/tests/setup";

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/domains/race/simulation/headToHead", () => ({
  calculateHeadToHeadOdds: vi.fn(() => [
    { horseId: "h1", winPct: 0.6, projectedBeyer: 85, projectedFinishTime: 95 },
    { horseId: "h2", winPct: 0.4, projectedBeyer: 78, projectedFinishTime: 98 },
  ]),
  runHeadToHeadSimulation: vi.fn(() => [
    {
      horseId: "h1",
      winPct: 0.58,
      avgFinishPosition: 1.4,
      avgFinishTime: 96,
      beyerRange: [80, 90],
      finishTimeRange: [93, 99],
    },
    {
      horseId: "h2",
      winPct: 0.42,
      avgFinishPosition: 1.6,
      avgFinishTime: 97,
      beyerRange: [73, 83],
      finishTimeRange: [94, 100],
    },
  ]),
}));

import { HeadToHeadSection } from "@/domains/horse/ui/HeadToHeadSection";
import { HorseBenchmarkDialog } from "@/domains/history/ui/HorseBenchmarkDialog";
import { renderWithStore } from "@/test-utils/renderWithStore";
import type { Horse } from "@/platform/game/types";
import type { Race } from "@/domains/race/simulation/types";
import { makePlayerOwned } from "@/domains/horse/simulation/ownership";

const mkHorse = (overrides: Partial<Horse> = {}): Horse =>
  ({
    id: "h1",
    name: "Thunder",
    age: 3,
    gender: "colt",
    energy: 80,
    peakingIndex: 0,
    form: 50,
    potential: 75,
    stats: {
      speed: 70,
      stamina: 70,
      acceleration: 70,
      temperament: 70,
      durability: 70,
      consistency: 70,
    } as any,
    surfaceAptitude: { Turf: 1.0, Dirt: 0.9, Synthetic: 0.95 },
    distanceAptitude: 1600,
    raceHistory: [],
    ownership: makePlayerOwned(),
    silk: { primary: "#ff0000", secondary: "#00ff00" } as any,
    ...overrides,
  }) as unknown as Horse;

/**
 * Waits until an open tooltip explains the number in the given comparison
 * terms. Fails if the tooltip never appears or never mentions them.
 */
async function tooltipExplains(...phrases: string[]) {
  await waitFor(() => {
    const texts = Array.from(document.body.querySelectorAll("[role='tooltip']")).map(
      (t) => t.textContent ?? "",
    );
    for (const phrase of phrases) {
      expect(texts.some((t) => t.includes(phrase))).toBe(true);
    }
  });
}

beforeEach(() => {
  // Radix portals tooltips onto body; drop leftovers from a previous test so
  // only the tooltip this test opens can satisfy the helper.
  document.body.querySelectorAll("[role='tooltip']").forEach((n) => n.remove());
});

describe("Head-to-head time tooltips", () => {
  it("explains what the projected finish time is compared against", async () => {
    const user = userEvent.setup();
    render(<HeadToHeadSection horses={[mkHorse({ id: "h1" }), mkHorse({ id: "h2" })]} />);

    await user.hover(screen.getAllByText("Finish Time")[0]);
    await tooltipExplains("other horses shown here", "distance and surface");
  });

  it("explains what the simulated average time is averaged over", async () => {
    const user = userEvent.setup();
    render(<HeadToHeadSection horses={[mkHorse({ id: "h1" }), mkHorse({ id: "h2" })]} />);
    fireEvent.click(screen.getByText("Run Simulation (50×)"));
    await waitFor(() => expect(screen.getAllByText("Avg Time").length).toBeGreaterThan(0));

    await user.hover(screen.getAllByText("Avg Time")[0]);
    await tooltipExplains("50 simulated runs", "Lower is faster");
  });
});

describe("Benchmark dialog time tooltips", () => {
  const races: Record<string, Race> = {
    r1: {
      id: "r1",
      name: "Derby Trial",
      day: 10,
      distance: 2000,
      surface: "Dirt",
      result: [{ horseId: "h-star" as any, time: 118.0, position: 1 }],
    } as Race,
  };

  const openDialog = () =>
    renderWithStore(
      <HorseBenchmarkDialog
        horseId="h-star"
        horseName="Star Galloper"
        open={true}
        onOpenChange={() => {}}
      />,
      { races },
    );

  it("explains what the career best pace is used to compare against", async () => {
    const user = userEvent.setup();
    openDialog();

    await user.hover(screen.getByText(/Career best pace/));
    await tooltipExplains("fastest run on record", "no run at a similar trip");
  });

  it("explains that the reference column is the real-world mark being chased", async () => {
    const user = userEvent.setup();
    openDialog();

    await user.hover(screen.getByText("Their / mi"));
    await tooltipExplains("real-world time", "measured against");
  });

  it("explains what the average pace delta averages", async () => {
    const user = userEvent.setup();
    openDialog();

    await user.hover(screen.getByText("Avg Pace Delta"));
    await tooltipExplains("every reference time");
  });
});
