import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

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

    it("does not trigger on non-multiple-of-7 day", async () => {
      const { rerender } = renderHook(() => useAutoSave());

      setupStore({ day: 5 });
      rerender();

      await waitFor(() => {
        expect(saveToSlot).not.toHaveBeenCalled();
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
