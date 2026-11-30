import { describe, it, expect } from "vitest";
import { fenceEventCommentary } from "@/domains/race/application/hooks/useLiveRaceSimulation";
import type { FenceEvent } from "@/domains/race/simulation/engine/fenceEvents";

const ev = (kind: FenceEvent["kind"], fenceIndex = 2): FenceEvent => ({
  kind,
  fenceIndex,
  horseId: "h1",
  tick: 100,
});

describe("fenceEventCommentary", () => {
  it("renders incident kinds as commentary lines", () => {
    expect(fenceEventCommentary(ev("fell"), "Denman", 8, 60)?.text).toBe(
      "Denman falls at fence 3!",
    );
    expect(fenceEventCommentary(ev("unseated"), "Denman", 8, 60)?.text).toBe(
      "Denman unseats the rider at fence 3!",
    );
    expect(fenceEventCommentary(ev("brought_down"), "Denman", 8, 60)?.text).toBe(
      "Denman is brought down at fence 3!",
    );
    expect(fenceEventCommentary(ev("refused"), "Denman", 8, 60)?.text).toBe(
      "Denman refuses at fence 3!",
    );
    expect(fenceEventCommentary(ev("pulled_up"), "Denman", 8, 60)?.text).toBe(
      "Denman is pulled up.",
    );
  });

  it("says 'the last' on the final fence", () => {
    expect(fenceEventCommentary(ev("fell", 7), "Denman", 8, 60)?.text).toBe(
      "Denman falls at the last!",
    );
  });

  it("marks eliminations high-impact but not refusals or pull-ups", () => {
    expect(fenceEventCommentary(ev("fell"), "D", 8, 60)?.isHighImpact).toBe(true);
    expect(fenceEventCommentary(ev("unseated"), "D", 8, 60)?.isHighImpact).toBe(true);
    expect(fenceEventCommentary(ev("brought_down"), "D", 8, 60)?.isHighImpact).toBe(true);
    expect(fenceEventCommentary(ev("refused"), "D", 8, 60)?.isHighImpact).toBeFalsy();
    expect(fenceEventCommentary(ev("pulled_up"), "D", 8, 60)?.isHighImpact).toBeFalsy();
  });

  it("returns null for clean 'jumped' events (would flood the feed)", () => {
    expect(fenceEventCommentary(ev("jumped"), "Denman", 8, 60)).toBeNull();
  });

  it("produces stable unique ids", () => {
    const a = fenceEventCommentary(ev("fell"), "D", 8, 60);
    const b = fenceEventCommentary(ev("fell", 3), "D", 8, 60);
    expect(a?.id).not.toBe(b?.id);
    expect(a?.type).toBe("FENCE");
    expect(a?.horseId).toBe("h1");
  });
});
