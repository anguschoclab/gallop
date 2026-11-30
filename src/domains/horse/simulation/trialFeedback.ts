import type { Horse } from "@/platform/game/types";
import { getJumpStat } from "@/domains/horse/simulation/stats";

export function generateRiderFeedback(
  horse: Horse,
  distance: number,
  surface: string,
  discipline?: "flat" | "hurdle" | "chase",
): string {
  const preferredDistance = horse.distanceAptitude;
  const preferredSurfaceAptitude =
    horse.surfaceAptitude[surface as "Turf" | "Dirt" | "Synthetic"] ?? 0.95;

  let feedback = "";
  if (preferredSurfaceAptitude < 0.95) {
    feedback += `"${horse.name} struggled to get proper traction on the ${surface} surface, feeling a bit green. `;
  } else {
    feedback += `"${horse.name} moved smoothly over the ${surface} surface. `;
  }

  const distDiff = Math.abs(preferredDistance - distance);
  if (distDiff > 400) {
    if (distance > preferredDistance) {
      feedback += `She ran out of steam in the final furlongs; this distance (${distance}m) is too long for her current stamina. `;
    } else {
      feedback += `She finished with plenty of energy but lacked the early speed; this sprint distance is too sharp for her. `;
    }
  } else {
    feedback += `She settled into a nice rhythm and handled the ${distance}m distance comfortably. `;
  }

  if (horse.stats.acceleration > 75) {
    feedback += `Showed an explosive turn of foot when asked to accelerate."`;
  } else {
    feedback += `Finished with a steady, grinding run."`;
  }

  if (discipline === "hurdle" || discipline === "chase") {
    const jumping = getJumpStat(horse);
    if (jumping >= 70) {
      feedback += ` Schooled beautifully over the ${discipline === "chase" ? "fences" : "hurdles"} — quick, careful, and never looked like falling.`;
    } else if (jumping >= 50) {
      feedback += ` Got over the ${discipline === "chase" ? "fences" : "hurdles"} safely enough, though the technique needs polish before race day.`;
    } else {
      feedback += ` Looked awkward and slow at the ${discipline === "chase" ? "fences" : "hurdles"} — real fall risk if asked to do this under pressure.`;
    }
  }
  return feedback;
}
