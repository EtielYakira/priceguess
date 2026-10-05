/**
 * Compute a bombastic verdict for a guess based on how far off it was.
 * Pure function — no i18n lookup here; caller resolves the i18nKey with t().
 */

export type VerdictTone = "win" | "close" | "far" | "wild";

export type Verdict = {
  i18nKey: string;
  tone: VerdictTone;
};

const WON_POOL: string[] = [
  "verdict.wonBull",
  "verdict.wonAdvisor",
  "verdict.wonBorn",
  "verdict.wonLegend",
  "verdict.wonPsychic",
];

/**
 * Deterministic pick from a pool based on a seed string (so message stays
 * stable across re-renders for the same guess).
 */
function pick(pool: string[], seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  const idx = Math.abs(h) % pool.length;
  return pool[idx];
}

export function getVerdict(params: {
  deltaPct: number;
  direction: "up" | "down";
  isCorrect: boolean;
  isLost: boolean;
  seed: string;
}): Verdict {
  const { deltaPct, direction, isCorrect, isLost, seed } = params;

  if (isCorrect) {
    return { i18nKey: pick(WON_POOL, seed), tone: "win" };
  }

  const abs = Math.abs(deltaPct);

  // If the player lost on final attempt, soften the tone a bit.
  if (isLost) {
    if (abs <= 15) return { i18nKey: "verdict.lostClose", tone: "close" };
    return { i18nKey: "verdict.lostFar", tone: "far" };
  }

  if (abs < 5) {
    return {
      i18nKey: direction === "up" ? "verdict.sliverLow" : "verdict.sliverHigh",
      tone: "close",
    };
  }

  if (abs < 15) {
    return {
      i18nKey: direction === "up" ? "verdict.closeUp" : "verdict.closeDown",
      tone: "close",
    };
  }

  if (abs < 50) {
    return {
      i18nKey: direction === "up" ? "verdict.farUp" : "verdict.farDown",
      tone: "far",
    };
  }

  if (abs < 100) {
    return {
      i18nKey: direction === "up" ? "verdict.movieUp" : "verdict.movieDown",
      tone: "wild",
    };
  }

  return {
    i18nKey: direction === "up" ? "verdict.absurdUp" : "verdict.absurdDown",
    tone: "wild",
  };
}
