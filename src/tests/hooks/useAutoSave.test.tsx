import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";

vi.mock("@/platform/game/store", () => ({
  useGame: vi.fn(),
}));

vi.mock("@/platform/persistence/storage/saveManager", () => ({
  saveToSlot: vi.fn(),
}));

import { useAutoSave } from "@/platform/game/hooks/useAutoSave";
import { useGame } from "@/platform/game/store";
import { saveToSlot } from "@/platform/persistence/storage/saveManager";

let mockState: any;

function setupStore(overrides: Record<string, unknown> = {}) {
  mockState = {
    day: 1,
    cash: 50000,
    playerProfile: { stableName: "Test" },
    ...overrides,
  };
  (useGame as any).mockImplementation((selector: any) => selector(mockState));
  (useGame as any).getState = vi.fn(() => mockState);
}

beforeEach(() => {
  vi.clearAllMocks();
  (saveToSlot as any).mockResolvedValue(undefined);
  setupStore();
});

describe("useAutoSave", () => {
  describe("auto-save error path", () => {
    it("calls console.error with auto-save prefix when saveToSlot rejects", async () => {
      (saveToSlot as any).mockRejectedValue(new Error("IndexedDB write failed"));
      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const { rerender } = renderHook(() => useAutoSave());

      setupStore({ day: 7 });
      rerender();

      await waitFor(() => {
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          "[Auto-Save] Failed to save game:",
          expect.any(Error),
        );
      });

      expect(saveToSlot).toHaveBeenCalledWith("autosave", "Auto-Save", mockState, true);

      consoleErrorSpy.mockRestore();
    });
  });

  describe("auto-save success path", () => {
    it("calls saveToSlot and does not call console.error on success", async () => {
      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const { rerender } = renderHook(() => useAutoSave());

      setupStore({ day: 7 });
      rerender();

      await waitFor(() => {
        expect(saveToSlot).toHaveBeenCalledTimes(1);
      });

      expect(consoleErrorSpy).not.toHaveBeenCalled();

      consoleErrorSpy.mockRestore();
    });
  });

  describe("guard conditions", () => {
    it("does not trigger on day 1", async () => {
      const { rerender } = renderHook(() => useAutoSave());

      setupStore({ day: 1 });
      rerender();

      await waitFor(() => {
        expect(saveToSlot).not.toHaveBeenCalled();
      });
    });

    it("saves on each settled day", async () => {
      const { rerender } = renderHook(() => useAutoSave());

      setupStore({ day: 5 });
      rerender();

      await waitFor(() => {
        expect(saveToSlot).toHaveBeenCalledTimes(1);
      });
    });

    it("does not trigger when day is unchanged", async () => {
      setupStore({ day: 7 });
      const { rerender } = renderHook(() => useAutoSave());

      setupStore({ day: 7 });
      rerender();

      await waitFor(() => {
        expect(saveToSlot).not.toHaveBeenCalled();
      });
    });
  });

  describe("never skipping a week", () => {
    it("saves after a jump that lands between multiples of seven", async () => {
      const { rerender } = renderHook(() => useAutoSave());

      setupStore({ day: 31 });
      rerender();

      await waitFor(() => {
        expect(saveToSlot).toHaveBeenCalledTimes(1);
      });
    });

    it("tries again on the next day after a failed save", async () => {
      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      (saveToSlot as any).mockRejectedValueOnce(new Error("IndexedDB write failed"));
      const { rerender } = renderHook(() => useAutoSave());

      setupStore({ day: 7 });
      rerender();
      await waitFor(() => {
        expect(consoleErrorSpy).toHaveBeenCalled();
      });

      setupStore({ day: 8 });
      rerender();
      await waitFor(() => {
        expect(saveToSlot).toHaveBeenCalledTimes(2);
      });

      consoleErrorSpy.mockRestore();
    });

    it("waits for a running advance to finish, then saves", async () => {
      const { rerender } = renderHook(() => useAutoSave());

      setupStore({ day: 7, execution: { status: "running" } });
      rerender();
      expect(saveToSlot).not.toHaveBeenCalled();

      setupStore({ day: 7, execution: { status: "idle" } });
      rerender();
      await waitFor(() => {
        expect(saveToSlot).toHaveBeenCalledTimes(1);
      });
    });
  });
});

it("serializes automatic checkpoints when a later day finishes mid-save", async () => {
  let finish!: () => void;
  (saveToSlot as any).mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const { rerender } = renderHook(() => useAutoSave());
  setupStore({ day: 2 });
  rerender();
  await waitFor(() => expect(saveToSlot).toHaveBeenCalledTimes(1));
  setupStore({ day: 3 });
  rerender();
  expect(saveToSlot).toHaveBeenCalledTimes(1);
  finish();
  await waitFor(() => expect(saveToSlot).toHaveBeenCalledTimes(2));
  expect((saveToSlot as any).mock.calls[1][2].day).toBe(3);
});

it("retries a failed checkpoint while the player stays on the same day", async () => {
  let retry!: () => void;
  const original = globalThis.setTimeout;
  const timer = vi.spyOn(globalThis, "setTimeout").mockImplementation(((
    callback: () => void,
    delay?: number,
    ...args: unknown[]
  ) => {
    if (delay === 5000) {
      retry = callback;
      return 999;
    }
    return original(callback, delay, ...args);
  }) as typeof setTimeout);
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  (saveToSlot as any).mockRejectedValueOnce(new Error("Storage temporarily unavailable"));
  const { rerender } = renderHook(() => useAutoSave());
  setupStore({ day: 2 });
  rerender();
  await waitFor(() => expect(errors).toHaveBeenCalled());
  act(() => retry());
  await waitFor(() => expect(saveToSlot).toHaveBeenCalledTimes(2));
  timer.mockRestore();
  errors.mockRestore();
});
