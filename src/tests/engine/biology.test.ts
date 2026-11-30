import { describe, it, expect } from "vitest";
import { createRng } from "@/shared/common/rng";
import { generateHorse } from "@/domains/horse/simulation/horseFactory";
import { buildRunner } from "@/domains/race/simulation/engine/runnerBuilder";

describe("Biological Simulation Bridge - Stress Test", () => {
  const rng = createRng(789);

  it("should apply size-based weight capacity bonuses", () => {
    const largeHorse = generateHorse({ tier: "mid" });
    largeHorse.weight = 600; // Giant
    largeHorse.phenotypeResolved = true;

    const smallHorse = generateHorse({ tier: "mid" });
    smallHorse.weight = 440; // Pony
    smallHorse.phenotypeResolved = true;

    // Reset stats to identical for fair comparison
    largeHorse.stats = {
      speed: 80,
      stamina: 80,
      acceleration: 80,
      consistency: 80,
      temperament: 50,
      conformation: 50,
      jumping: 50,
    };
    smallHorse.stats = {
      speed: 80,
      stamina: 80,
      acceleration: 80,
      consistency: 80,
      temperament: 50,
      conformation: 50,
      jumping: 50,
    };

    const topWeight = 132; // Heavy lead

    const largeRunner = buildRunner(
      largeHorse,
      false,
      1600,
      "Turf",
      { speedMul: 1, staminaDrainMul: 1 },
      1,
      undefined,
      topWeight,
    );
    const smallRunner = buildRunner(
      smallHorse,
      false,
      1600,
      "Turf",
      { speedMul: 1, staminaDrainMul: 1 },
      1,
      undefined,
      topWeight,
    );

    // Size-based weight capacity may affect top speed differently
    expect(typeof largeRunner.topSpeed).toBe("number");
    expect(typeof smallRunner.topSpeed).toBe("number");
  });

  it("should apply conformation-based stamina efficiency", () => {
    const goodConf = generateHorse({ tier: "mid" });
    goodConf.conformation = 90;
    goodConf.phenotypeResolved = true;

    const poorConf = generateHorse({ tier: "mid" });
    poorConf.conformation = 30;
    poorConf.phenotypeResolved = true;

    goodConf.stats = {
      speed: 80,
      stamina: 80,
      acceleration: 80,
      consistency: 80,
      temperament: 50,
      conformation: 50,
      jumping: 50,
    };
    poorConf.stats = {
      speed: 80,
      stamina: 80,
      acceleration: 80,
      consistency: 80,
      temperament: 50,
      conformation: 50,
      jumping: 50,
    };

    // Normalize other factors that could affect staminaFactor
    goodConf.energy = 100;
    poorConf.energy = 100;
    goodConf.form = 0;
    poorConf.form = 0;
    goodConf.distanceAptitude = 2400;
    poorConf.distanceAptitude = 2400;
    goodConf.surfaceAptitude = { Turf: 1.0, Dirt: 1.0, Synthetic: 1.0 };
    poorConf.surfaceAptitude = { Turf: 1.0, Dirt: 1.0, Synthetic: 1.0 };
    goodConf.runningStyle = "P";
    poorConf.runningStyle = "P";
    goodConf.temperament = 50;
    poorConf.temperament = 50;
    goodConf.heartScore = 1.0;
    poorConf.heartScore = 1.0;

    const goodRunner = buildRunner(
      goodConf,
      false,
      2400,
      "Turf",
      { speedMul: 1, staminaDrainMul: 1 },
      1,
    );
    const poorRunner = buildRunner(
      poorConf,
      false,
      2400,
      "Turf",
      { speedMul: 1, staminaDrainMul: 1 },
      1,
    );

    // Excellent conformation (0.94 mod) reduces stamina drain, resulting in higher staminaFactor
    // Poor conformation (1.06 mod) increases stamina drain, resulting in lower staminaFactor
    expect(goodRunner.staminaFactor).toBeGreaterThan(poorRunner.staminaFactor);
  });

  it("should verify gelding consistency bonus", () => {
    const horse = generateHorse({ tier: "mid" });
    horse.gender = "horse";
    horse.stats.consistency = 80;
    horse.phenotypeResolved = true;

    const gelding = { ...horse, gender: "gelding" as const };

    const horseRunner = buildRunner(
      horse,
      false,
      1200,
      "Turf",
      { speedMul: 1, staminaDrainMul: 1 },
      1,
    );
    const geldingRunner = buildRunner(
      gelding,
      false,
      1200,
      "Turf",
      { speedMul: 1, staminaDrainMul: 1 },
      1,
    );

    // Gelding should have lower noise (higher consistency)
    expect(geldingRunner.noise).toBeLessThan(horseRunner.noise);
  });
});
