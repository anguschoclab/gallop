/**
 * fenceEvents.ts - Per-fence incident rolls for jumps races (hurdle / chase)
 *
 * Called from raceSession.step() AFTER stepRunner for each live runner on a
 * jumps race. Rolls fall / unseat / refusal / brought-down outcomes at each
 * fence, applies the velocity penalty for jumping, and flags DNFs.
 *
 * Determinism: consumes rng only when a fence is actually crossed, so flat
 * races (and ticks with no crossing) draw nothing — flat-race parity holds.
 */

import type { Runner } from "@/domains/race/model/engine/runnerTypes";
import type { DnfReason } from "@/domains/race/model/jumpsConstants";
import type { Rng } from "@/shared/common/rng";

export interface FenceEvent {
  kind: "jumped" | "fell" | "unseated" | "refused" | "brought_down" | "pulled_up";
  fenceIndex: number;
  horseId: string;
  tick: number;
}

/** Base per-fence fall probability at jumpSkill 0, fast going. */
const FALL_BASE: Record<"hurdle" | "chase", number> = {
  hurdle: 0.015,
  chase: 0.03,
};
/** Base refusal probability at jumpSkill 0. */
const REFUSE_BASE = 0.01;
/** Chance of being brought down when another runner just fell at the same fence. */
const BROUGHT_DOWN_BASE = 0.1;
/** Refusal velocity penalty. */
const REFUSE_VELOCITY_MUL = 0.65;
/** Pull-up gate: chase only, second half, blown stamina. */
const PULL_UP_MIN_PROGRESS = 0.5;
const PULL_UP_STAMINA_GATE = 0.25;
const PULL_UP_RATE = 0.02;

function velocityPenaltyMul(jumpSkill: number): number {
  // ~20% speed loss at skill 0 shrinking to ~2% at skill 1
  return 0.8 + 0.18 * Math.min(1, Math.max(0, jumpSkill));
}

function dnf(runner: Runner, reason: DnfReason): void {
  runner.finishTime = Infinity;
  runner.dnfReason = reason;
  if (reason === "fell" || reason === "unseated" || reason === "brought_down") {
    runner.fell = true;
  } else {
    runner.pulledUp = true;
  }
}

/**
 * Roll the outcome of a runner clearing (or failing) a fence.
 *
 * @param runner - The runner (mutated: velocity penalty, DNF flags)
 * @param fenceIndex - Index of the fence being crossed
 * @param format - "hurdle" or "chase"
 * @param goingMul - Going multiplier (>1 for soft/heavy ground raises fall risk)
 * @param fallersAtFence - horseIds that fell at this same fence recently
 * @param rng - seeded rng (one draw per call)
 * @param tick - current race tick
 */
export function resolveFenceCrossing(
  runner: Runner,
  fenceIndex: number,
  format: "hurdle" | "chase",
  goingMul: number,
  fallersAtFence: Set<string>,
  rng: Rng,
  tick: number,
): FenceEvent | null {
  const skill = Math.min(1, Math.max(0, runner.jumpSkill ?? 0.5));
  const roll = rng.next();

  const fallP = FALL_BASE[format] * (1 - skill) * Math.max(1, goingMul);
  // Refusals peak at middling skill: poor jumpers fall, great jumpers never refuse.
  const refuseP = REFUSE_BASE * 4 * skill * (1 - skill);

  let kind: FenceEvent["kind"];
  if (fallersAtFence.size > 0 && roll < BROUGHT_DOWN_BASE * (1 - 0.5 * skill)) {
    kind = "brought_down";
  } else if (roll < fallP) {
    kind = roll < fallP / 2 ? "fell" : "unseated";
  } else if (roll < fallP + refuseP) {
    kind = "refused";
  } else {
    kind = "jumped";
  }

  switch (kind) {
    case "brought_down":
      dnf(runner, "brought_down");
      break;
    case "fell":
      dnf(runner, "fell");
      break;
    case "unseated":
      dnf(runner, "unseated");
      break;
    case "refused":
      runner.velocity *= REFUSE_VELOCITY_MUL;
      break;
    default:
      runner.velocity *= velocityPenaltyMul(skill);
  }

  return { kind, fenceIndex, horseId: runner.horseId, tick };
}

/**
 * Pulled-up check for chases: a runner that has blown its stamina in the second
 * half can be eased out of the race (DNF, no fall).
 *
 * @param runner - The runner (mutated on pull-up)
 * @param format - "hurdle" or "chase" (hurdles never pull up)
 * @param progress - Race progress 0-1
 * @param rng - seeded rng
 * @param tick - current race tick
 */
export function checkPullUp(
  runner: Runner,
  format: "hurdle" | "chase",
  progress: number,
  rng: Rng,
  tick: number,
): FenceEvent | null {
  if (format !== "chase") return null;
  if (progress < PULL_UP_MIN_PROGRESS) return null;
  if ((runner.staminaFactor ?? 1) >= PULL_UP_STAMINA_GATE) return null;
  if (rng.next() >= PULL_UP_RATE) return null;

  dnf(runner, "pulled_up");
  return {
    kind: "pulled_up",
    fenceIndex: runner.nextFenceIdx ?? 0,
    horseId: runner.horseId,
    tick,
  };
}
