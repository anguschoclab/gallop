import { describe, expect, it } from "vitest";
import { createTestHorse } from "@/tests/helpers";
import { makeNpcOwned } from "@/domains/horse/simulation/ownership";
import { asNpcStableId } from "@/shared/types/branded";
import type { Horse } from "@/platform/game/types";
import { recordTrainingForecasts } from "@/domains/training/simulation/trainingForecastLog";
import {
  buildForecastAccuracy,
  forecastVerdict,
} from "@/domains/training/simulation/trainingForecastView";
import { forecastTotal } from "@/domains/training/model/trainingForecast";

function trainee(id: string, overrides: Partial<Horse> = {}): Horse {
  return createTestHorse({
    id,
    name: id,
    age: 4,
    peakAge: 5,
    potential: 100,
    trainability: 1,
    energy: 100,
    stats: { speed: 50, stamina: 50, acceleration: 50, consistency: 50 },
    ...overrides,
  } as Partial<Horse>) as Horse;
}

const base = (horses: Horse[], day: number) => ({
  horses,
  races: [],
  day,
  cash: 100_000,
  trainedHorseIds: new Set(horses.map((h) => h.id as string)),
});

describe("training forecast tracking", () => {
  it("saves a seven-day projection for each trained horse and no one else", () => {
    const mine = trainee("a");
    const idle = trainee("b");
    const rival = trainee("c", { ownership: makeNpcOwned(asNpcStableId("s1")) } as Partial<Horse>);
    const log = recordTrainingForecasts(undefined, {
      ...base([mine, idle, rival], 10),
      trainedHorseIds: new Set(["a", "c"]),
    });
    expect(Object.keys(log)).toEqual(["a"]);
    const record = log["a"]![0]!;
    expect(record.startDay).toBe(10);
    expect(record.endDay).toBe(17);
    expect(record.actual).toBeUndefined();
    expect(record.workouts).toBeGreaterThan(0);
    expect(forecastTotal(record.projected)).toBeGreaterThan(0);
  });

  it("keeps one running window until day seven, then records the real change and starts the next", () => {
    const start = trainee("a");
    let log = recordTrainingForecasts(undefined, base([start], 10));
    const midweek = trainee("a", {
      stats: { speed: 51, stamina: 50, acceleration: 50, consistency: 50 },
    } as Partial<Horse>);
    log = recordTrainingForecasts(log, base([midweek], 13));
    expect(log["a"]).toHaveLength(1);
    expect(log["a"]![0]!.actual).toBeUndefined();

    const end = trainee("a", {
      stats: { speed: 52, stamina: 51.5, acceleration: 49, consistency: 50 },
    } as Partial<Horse>);
    log = recordTrainingForecasts(log, base([end], 17));
    expect(log["a"]).toHaveLength(2);
    expect(log["a"]![0]!.actual).toEqual({ speed: 2, stamina: 1.5, acceleration: -1 });
    expect(log["a"]![1]!.startDay).toBe(17);
    expect(log["a"]![1]!.baseline.speed).toBe(52);
  });

  it("drops horses the player no longer owns", () => {
    const log = recordTrainingForecasts(undefined, base([trainee("a")], 10));
    const sold = trainee("a", { ownership: makeNpcOwned(asNpcStableId("s1")) } as Partial<Horse>);
    expect(recordTrainingForecasts(log, base([sold], 11))).toEqual({});
  });

  it("compares real gains with projections across weeks and the races run in them", () => {
    const horse = trainee("a", {
      stats: { speed: 53, stamina: 51, acceleration: 50, consistency: 50 },
      raceHistory: [
        { raceId: "r1", raceName: "Opener", position: 2, day: 12, fieldSize: 8 },
        { raceId: "r2", raceName: "Second Start", position: 1, day: 20 },
        { raceId: "r3", raceName: "Still Running", position: 4, day: 26 },
      ],
    } as Partial<Horse>);
    const stats = (speed: number, stamina: number, acceleration: number) => ({
      speed,
      stamina,
      acceleration,
    });
    const summary = buildForecastAccuracy(
      {
        a: [
          {
            startDay: 10,
            endDay: 17,
            planLabel: "Daily · Standard",
            baseline: stats(50, 50, 50),
            projected: stats(2, 1, 0),
            workouts: 5,
            spend: 375,
            actual: stats(1, 0.5, 0),
          },
          {
            startDay: 17,
            endDay: 24,
            planLabel: "Daily · Standard",
            baseline: stats(51, 50.5, 50),
            projected: stats(1, 1, 0),
            workouts: 5,
            spend: 375,
            actual: stats(2, 0.5, 0),
          },
          {
            startDay: 24,
            endDay: 31,
            planLabel: "Daily · Hard",
            baseline: stats(53, 51, 50),
            projected: stats(3, 0, 0),
            workouts: 5,
            spend: 600,
          },
        ],
      },
      [horse],
      27,
    );
    const row = summary.horses[0]!;
    expect(row.completedWindows).toBe(2);
    expect(row.races).toBe(2);
    expect(row.projectedTotal).toBe(5);
    expect(row.actualTotal).toBe(4);
    expect(row.difference).toBe(-1);
    expect(row.verdict).toBe("on_track");
    // Newest first; the running week shows gains so far and is left out of totals.
    expect(row.windows[0]!.complete).toBe(false);
    expect(row.windows[0]!.actualTotal).toBe(0);
    expect(row.windows[0]!.races.map((r) => r.raceName)).toEqual(["Still Running"]);
    expect(row.windows[2]!.difference).toBe(-1.5);
    expect(row.windows[2]!.races).toEqual([
      { day: 12, raceName: "Opener", position: 2, fieldSize: 8 },
    ]);
    expect(summary.completedWindows).toBe(2);
    expect(summary.races).toBe(2);
  });

  it("calls a gap of more than half a point a week ahead or behind", () => {
    expect(forecastVerdict(0.5)).toBe("on_track");
    expect(forecastVerdict(0.6)).toBe("ahead");
    expect(forecastVerdict(-0.6)).toBe("behind");
  });
});
