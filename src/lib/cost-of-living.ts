/**
 * Compute a funny "cost-of-living" label for a single guess.
 * Pure function — caller resolves the i18nKey with t().
 */

export type MeterTone = "win" | "near" | "far";

export type MeterLabel = {
  i18nKey: string;
  tone: MeterTone;
};

export function getCostOfLivingLabel(params: {
  deltaPct: number;
  direction: "up" | "down";
  isCorrect: boolean;
}): MeterLabel {
  const { deltaPct, direction, isCorrect } = params;

  if (isCorrect) return { i18nKey: "meter.advisor", tone: "win" };

  const abs = Math.abs(deltaPct);

  if (abs < 3) return { i18nKey: "meter.dealer", tone: "near" };
  if (abs < 15) return { i18nKey: "meter.savvy", tone: "near" };

  if (abs < 40) {
    return direction === "up"
      ? { i18nKey: "meter.sucker", tone: "far" } // guessed too low → price is higher
      : { i18nKey: "meter.cheapskate", tone: "far" };
  }

  if (abs < 100) {
    return direction === "up"
      ? { i18nKey: "meter.timeTraveler", tone: "far" }
      : { i18nKey: "meter.tycoon", tone: "far" };
  }

  return direction === "up"
    ? { i18nKey: "meter.mars", tone: "far" }
    : { i18nKey: "meter.tycoon", tone: "far" };
}
