/**
 * ResultOverlay.stewards.test.tsx — the stewards column on the results table.
 * Each runner shows its inquiry outcome (or "Inquiry" while pending), falls
 * back to the durable raceHistory stamp, and "—" for clean runners.
 */
import { describe, it, expect, vi } from "vitest";
import { createElement, type ReactNode } from "react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...props }: { children?: ReactNode }) => createElement("a", props, children),
}));

import { ResultOverlay } from "@/domains/race/ui/ResultOverlay";
import { renderWithStore } from "@/test-utils/renderWithStore";
import type { Runner } from "@/domains/race/model/engine/runnerTypes";
import type { StewardsInquiry } from "@/domains/stewards/model/stewardTypes";
import type { Horse } from "@/platform/game/types";
import { createTestHorse } from "@/tests/helpers/createTestHorse";

const makeRunner = (overrides: Partial<Runner> & { horse: Horse }): Runner =>
  ({
    horseId: overrides.horse.id,
    name: overrides.name ?? overrides.horse.name,
    silk: "#fff",
    isPlayer: true,
    finishTime: 96,
    gate: 3,
    position: 1,
    velocity: 0,
    lane: 1,
    targetLane: 1,
    laneVelocity: 0,
    topSpeed: 10,
    accel: 1,
    staminaFactor: 1,
    noise: 0,
    affinityBonus: 0,
    runningStyle: "P",
    draftingHorseId: null,
    weight: 55,
    ...overrides,
  }) as unknown as Runner;

const makeInquiry = (overrides: Partial<StewardsInquiry>): StewardsInquiry => ({
  id: "inq-1",
  raceId: "race-1",
  day: 10,
  type: "interference",
  status: "resolved",
  outcome: "disqualification",
  accusedHorseId: "horse-A" as any,
  description: "Bumped rival",
  ...overrides,
});

const baseRace = {
  id: "race-1",
  name: "Test Stakes",
  purse: 100000,
  distance: 1600,
};

describe("ResultOverlay — stewards column", () => {
  it("renders a Stewards header", () => {
    const horse = createTestHorse({ id: "horse-A" });
    const { getByText } = renderWithStore(
      <ResultOverlay race={baseRace} runners={[makeRunner({ horse })]} onClose={vi.fn()} />,
    );
    expect(getByText("Stewards")).toBeTruthy();
  });

  it("shows the inquiry outcome badge for the accused runner", () => {
    const horse = createTestHorse({ id: "horse-A", name: "Bad Boy" });
    const clean = createTestHorse({ id: "horse-B", name: "Clean" });
    const { getByText } = renderWithStore(
      <ResultOverlay
        race={{
          ...baseRace,
          inquiries: [makeInquiry({})],
        }}
        runners={[makeRunner({ horse }), makeRunner({ horse: clean })]}
        onClose={vi.fn()}
      />,
    );
    expect(getByText("Disqualification")).toBeTruthy();
  });

  it("shows 'Inquiry' for a pending inquiry without outcome", () => {
    const horse = createTestHorse({ id: "horse-A", name: "Bad Boy" });
    const { getByText } = renderWithStore(
      <ResultOverlay
        race={{
          ...baseRace,
          inquiries: [makeInquiry({ status: "pending", outcome: undefined })],
        }}
        runners={[makeRunner({ horse })]}
        onClose={vi.fn()}
      />,
    );
    expect(getByText("Inquiry")).toBeTruthy();
  });

  it("falls back to the raceHistory stamp when no inquiries prop is present", () => {
    const horse = createTestHorse({
      id: "horse-A",
      name: "Bad Boy",
      raceHistory: [
        {
          raceId: "race-1",
          raceName: "Test Stakes",
          position: 4,
          day: 10,
          stewardsType: "improper_riding",
          stewardsOutcome: "dq_placed_last",
        },
      ],
    });
    const { getByText } = renderWithStore(
      <ResultOverlay race={baseRace} runners={[makeRunner({ horse })]} onClose={vi.fn()} />,
    );
    expect(getByText("DQ - Placed Last")).toBeTruthy();
  });

  it("shows an em-dash for a runner with no stewards record", () => {
    const horse = createTestHorse({ id: "horse-A", name: "Clean" });
    const { container } = renderWithStore(
      <ResultOverlay race={baseRace} runners={[makeRunner({ horse })]} onClose={vi.fn()} />,
    );
    expect(container.textContent).toContain("—");
  });
});
