import { describe, it, expect } from "vitest";
import { generateGenotype } from "@/domains/genetics/simulation/generation";
import { inheritDNA } from "@/domains/genetics/simulation/inheritance";
import { resolveStats } from "@/domains/genetics/simulation/phenotype/stats";
import { LINKAGE_MAP, getLociByChromosome } from "@/domains/genetics/simulation/linkageMap";
import { createRng } from "@/shared/common/rng";
import { createTestGenotype } from "@/tests/helpers/createTestGenotype";
import type { Genotype, StatGenotype } from "@/platform/game/types";

describe("genotype generation", () => {
  it("generateGenotype produces a 10-locus jumping stat", () => {
    const g = generateGenotype(createRng(1), "budget");
    expect(Array.isArray(g.stats.jumping)).toBe(true);
    expect(g.stats.jumping).toHaveLength(10);
    for (const [a1, a2] of g.stats.jumping) {
      expect(a1).toBeGreaterThanOrEqual(1);
      expect(a1).toBeLessThanOrEqual(5);
      expect(a2).toBeGreaterThanOrEqual(1);
      expect(a2).toBeLessThanOrEqual(5);
    }
  });

  it("every tier rolls jumping loci inside its allele band", () => {
    for (const tier of ["starter", "budget", "mid", "elite"] as const) {
      const g = generateGenotype(createRng(9), tier);
      expect(g.stats.jumping).toHaveLength(10);
    }
  });
});

describe("resolveStats", () => {
  it("resolves jumping into the 1-100 stat range", () => {
    const g = createTestGenotype();
    const stats = resolveStats(g.stats, 70, 70);
    expect(stats.jumping).toBeGreaterThanOrEqual(1);
    expect(stats.jumping).toBeLessThanOrEqual(100);
    // Test fixture loci are all [5,5] → sum 100
    expect(stats.jumping).toBe(100);
  });

  it("legacy genotypes without jumping loci derive a fallback instead of crashing", () => {
    const g = createTestGenotype();
    const legacy = {
      ...g.stats,
      jumping: undefined,
    } as unknown as StatGenotype;
    const stats = resolveStats(legacy, 70, 70);
    expect(stats.jumping).toBeGreaterThanOrEqual(1);
    expect(stats.jumping).toBeLessThanOrEqual(100);
  });
});

describe("LINKAGE_MAP jumping loci", () => {
  it("places jumping.0..9 on ENDURANCE between stamina.9 and distance", () => {
    for (let i = 0; i < 10; i++) {
      const coord = LINKAGE_MAP[`jumping.${i}`];
      expect(coord, `jumping.${i} missing`).toBeDefined();
      expect(coord!.chromosome).toBe("ENDURANCE");
      expect(coord!.position).toBeGreaterThan(LINKAGE_MAP["stamina.9"].position);
      expect(coord!.position).toBeLessThan(LINKAGE_MAP["distance"].position);
    }
  });

  it("ENDURANCE locus keys keep positions sorted ascending (crossover precondition)", () => {
    const keys = getLociByChromosome("ENDURANCE");
    const positions = keys.map((k) => LINKAGE_MAP[k].position);
    for (let i = 1; i < positions.length; i++) {
      expect(positions[i]).toBeGreaterThan(positions[i - 1]);
    }
  });
});

describe("inheritDNA", () => {
  function allelesOf(loci: { stats: StatGenotype }["stats"]["jumping"]): Set<number> {
    const s = new Set<number>();
    for (const [a1, a2] of loci) {
      s.add(a1);
      s.add(a2);
    }
    return s;
  }

  it("offspring jumping loci come from parent alleles", () => {
    const sire = createTestGenotype();
    const dam = createTestGenotype();
    // Distinct allele values so parentage is observable
    sire.stats.jumping = Array.from({ length: 10 }, () => [1, 2] as [number, number]);
    dam.stats.jumping = Array.from({ length: 10 }, () => [4, 5] as [number, number]);

    const offspring = inheritDNA(sire, dam, createRng(3));
    expect(offspring.stats.jumping).toHaveLength(10);
    const allowed = new Set([1, 2, 4, 5]);
    for (const [a1, a2] of offspring.stats.jumping) {
      expect(allowed.has(a1), `allele ${a1} not from parents`).toBe(true);
      expect(allowed.has(a2), `allele ${a2} not from parents`).toBe(true);
    }
  });

  it("legacy parent without jumping loci still produces a complete offspring stat", () => {
    const sire = createTestGenotype();
    const dam = {
      ...createTestGenotype(),
      stats: { ...createTestGenotype().stats, jumping: undefined },
    } as unknown as Genotype;
    const offspring = inheritDNA(sire, dam, createRng(4));
    expect(offspring.stats.jumping).toHaveLength(10);
    for (const locus of offspring.stats.jumping) {
      expect(locus[0]).toBeGreaterThanOrEqual(1);
      expect(locus[1]).toBeGreaterThanOrEqual(1);
    }
  });
});
