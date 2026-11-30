/**
 * healthInjury.ts - Health, energy, and injury impact generators
 *
 * Extracted from raceImpactGenerator.ts.
 */

import type { AnyImpact } from "@/platform/resolver/impacts";
import type { InsurancePayoutImpact } from "@/platform/resolver/impacts";
import type { Rng } from "@/shared/common/rng";
import { generateUUID } from "@/shared/uuid/uuid";
import { generateEnergyImpact } from "@/domains/race/simulation/impacts/energyFormFame";
import { rollForInjury } from "@/domains/health/simulation/healthSystem";
import type { InjuryWeatherContext } from "@/domains/health/simulation/healthSystem";
import { INSURANCE_CONFIG } from "@/domains/insurance/model/insuranceTypes";
import { calculateBaseHorseValue } from "@/domains/horse/simulation/pricing";
import type { StaffMember } from "@/domains/staff/model/staffTypes";
import type { Horse } from "@/platform/game/types";
import {
  FELL_INJURY_MULTIPLIER,
  UNSEATED_INJURY_MULTIPLIER,
  type DnfReason,
} from "@/domains/race/model/jumpsConstants";

export function generateHealthInjuryImpacts(
  horse: Horse,
  newDay: number,
  hiredStaff: StaffMember[],
  injuryWeatherCtx: InjuryWeatherContext,
  rng?: Rng,
  getId?: () => string,
  dnfReason?: DnfReason,
): AnyImpact[] {
  const impacts: AnyImpact[] = [];

  // Energy expenditure
  impacts.push(generateEnergyImpact(horse.id, newDay, rng, getId));

  // Health: Roll for potential injuries — elevated risk after a fall.
  const riskMultiplier =
    dnfReason === "fell"
      ? FELL_INJURY_MULTIPLIER
      : dnfReason === "unseated" || dnfReason === "brought_down"
        ? UNSEATED_INJURY_MULTIPLIER
        : undefined;
  if (rng) {
    const injury = rollForInjury(
      rng,
      horse,
      newDay,
      hiredStaff,
      injuryWeatherCtx,
      getId,
      riskMultiplier,
    );
    if (injury) {
      impacts.push(injury);
      // Insurance payout for career-ending injuries
      if (injury.severity === "career-ending" && horse.insurancePolicy) {
        const coveragePercent = INSURANCE_CONFIG.COVERAGE[horse.insurancePolicy.type];
        if (coveragePercent > 0) {
          const horseValue = calculateBaseHorseValue(horse, "mid");
          const payout = Math.round(horseValue * coveragePercent);
          if (payout > 0) {
            impacts.push({
              id: getId ? getId() : generateUUID(rng),
              intentId: "",
              day: newDay,
              phase: "raceResolution",
              logLevel: "always",
              type: "insurance_payout",
              horseId: horse.id,
              amount: payout,
              reason: `Insurance payout for ${horse.name} (${horse.insurancePolicy.type})`,
            } as InsurancePayoutImpact);
          }
        }
      }
    }
  }

  return impacts;
}
