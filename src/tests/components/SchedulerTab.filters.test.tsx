/**
 * SchedulerTab.filters.test.tsx — quick filter pills narrow the campaign list.
 * Chips: Attention (undismissed flags), Auto, Manual (autoManaged toggle),
 * plus Reset while a filter is active.
 */
import { describe, it, expect, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { createElement, type ReactNode } from "react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...props }: { children?: ReactNode }) => createElement("a", props, children),
}));

import { SchedulerTab } from "@/domains/racing/ui/SchedulerTab";
import { renderWithStore } from "@/test-utils/renderWithStore";
import { createTestHorse } from "@/tests/helpers/createTestHorse";
import { h2r } from "@/tests/helpers/sampleGameState";
import type { HorseCampaign } from "@/domains/calendar/model/campaignTypes";

const makeCampaign = (overrides: Partial<HorseCampaign>): HorseCampaign => ({
  horseId: "h1" as HorseCampaign["horseId"],
  goalType: "free_run",
  autoManaged: false,
  flags: [],
  slots: [],
  confirmedAptitudes: {
    surfaceStarts: { Turf: 0, Dirt: 0, Synthetic: 0 },
    distanceBandStarts: { sprint: 0, mile: 0, intermediate: 0, staying: 0 },
  },
  createdDay: 0,
  lastReviewedDay: 0,
  ...overrides,
});

function seed() {
  const auto = createTestHorse({ id: "h-auto", name: "Auto Star" });
  const manual = createTestHorse({ id: "h-manual", name: "Manual Star" });
  const flagged = createTestHorse({ id: "h-flag", name: "Flagged Star" });
  return {
    horses: h2r([auto, manual, flagged]),
    races: {},
    campaigns: [
      makeCampaign({ horseId: "h-auto" as any, autoManaged: true }),
      makeCampaign({ horseId: "h-manual" as any, autoManaged: false }),
      makeCampaign({
        horseId: "h-flag" as any,
        autoManaged: false,
        flags: [{ day: 1, type: "low_energy", message: "Low energy", dismissed: false }],
      }),
    ],
  };
}

describe("SchedulerTab — campaign quick filters", () => {
  it("renders Attention / Auto / Manual chips", () => {
    renderWithStore(<SchedulerTab />, seed() as any);
    expect(screen.getByRole("button", { name: /^attention$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^auto$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^manual$/i })).toBeTruthy();
  });

  it("Auto narrows to autoManaged campaigns only", () => {
    const { container } = renderWithStore(<SchedulerTab />, seed() as any);
    fireEvent.click(screen.getByRole("button", { name: /^auto$/i }));
    expect(container.textContent).toContain("Auto Star");
    expect(container.textContent).not.toContain("Manual Star");
    expect(container.textContent).not.toContain("Flagged Star");
  });

  it("Manual narrows to non-auto campaigns", () => {
    const { container } = renderWithStore(<SchedulerTab />, seed() as any);
    fireEvent.click(screen.getByRole("button", { name: /^manual$/i }));
    expect(container.textContent).not.toContain("Auto Star");
    expect(container.textContent).toContain("Manual Star");
    expect(container.textContent).toContain("Flagged Star");
  });

  it("Attention narrows to campaigns with undismissed flags", () => {
    const { container } = renderWithStore(<SchedulerTab />, seed() as any);
    fireEvent.click(screen.getByRole("button", { name: /^attention$/i }));
    expect(container.textContent).not.toContain("Auto Star");
    expect(container.textContent).not.toContain("Manual Star");
    expect(container.textContent).toContain("Flagged Star");
  });

  it("Reset restores the full list", () => {
    const { container } = renderWithStore(<SchedulerTab />, seed() as any);
    fireEvent.click(screen.getByRole("button", { name: /^auto$/i }));
    fireEvent.click(screen.getByRole("button", { name: /reset/i }));
    expect(container.textContent).toContain("Auto Star");
    expect(container.textContent).toContain("Manual Star");
    expect(container.textContent).toContain("Flagged Star");
  });
});
