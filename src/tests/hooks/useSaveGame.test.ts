import { beforeEach, describe, expect, it, vi } from "vitest";
const { enqueue, saveToSlot, state } = vi.hoisted(() => ({
  enqueue: vi.fn().mockResolvedValue(undefined),
  saveToSlot: vi.fn().mockResolvedValue(undefined),
  state: {
    day: 120,
    cash: 42000,
    engineRevision: 119,
    execution: { status: "idle" },
    action: () => {},
  },
}));
vi.mock("@/platform/game/store", () => ({
  useGame: { getState: () => state },
  saveCoordinator: { enqueue },
}));
vi.mock("@/platform/persistence/storage/saveManager", () => ({ saveToSlot }));
import { saveGameNow } from "@/platform/game/hooks/useSaveGame";
import { getSaveStatus, _resetSaveStatus } from "@/platform/persistence/storage/saveStatus";
beforeEach(() => {
  vi.clearAllMocks();
  _resetSaveStatus();
  state.execution.status = "idle";
});
describe("long-game manual saving", () => {
  it("carries the live revision to the coordinator, not into the saved slot", async () => {
    await saveGameNow();
    expect(enqueue.mock.calls[0]?.[0]).toMatchObject({
      day: 120,
      cash: 42000,
      engineRevision: 119,
    });
    expect(saveToSlot.mock.calls[0]?.[2]).not.toHaveProperty("engineRevision");
    expect(saveToSlot.mock.calls[0]?.[2]).not.toHaveProperty("action");
    expect(getSaveStatus()).toMatchObject({ lastSavedDay: 120, saving: false });
  });
  it("does not claim success when a working save fails, and can retry", async () => {
    enqueue.mockRejectedValueOnce(new Error("Storage full"));
    await expect(saveGameNow()).rejects.toThrow("Storage full");
    expect(getSaveStatus().errorSource).toBe("working");
    expect(saveToSlot).not.toHaveBeenCalled();
    await saveGameNow();
    expect(getSaveStatus().error).toBeUndefined();
  });
  it("refuses a partially advanced world", async () => {
    state.execution.status = "running";
    await expect(saveGameNow()).rejects.toThrow("Wait for the current advance");
    expect(enqueue).not.toHaveBeenCalled();
  });
});
