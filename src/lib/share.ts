type AttemptResult = {
  isCorrect: boolean;
  proximity: "near" | "far";
};

/**
 * Generate a Wordle-style emoji grid for the daily game.
 */
export function generateDailyShareText(
  attempts: AttemptResult[],
  won: boolean,
  date: string
): string {
  const emojis = attempts
    .map((a) => {
      if (a.isCorrect) return "🟩";
      if (a.proximity === "near") return "🟧";
      return "🟥";
    })
    .join("");

  const score = won ? `${attempts.length}/6` : "X/6";

  return `נחש את המחיר! 🏷️\n📅 ${date}\n${emojis} (${score})\nhttps://price.etiel.dev`;
}

/**
 * Generate share text for a 1v1 match result.
 */
export function generate1v1ShareText(
  won: boolean,
  attempts: number,
  ratingChange?: number,
  newRating?: number
): string {
  const result = won
    ? `ניצחתי ב-${attempts} ניסיונות!`
    : `הפסדתי אחרי ${attempts} ניסיונות`;

  let text = `⚔️ נחש את המחיר! 1v1\n${result}`;

  if (newRating !== undefined && ratingChange !== undefined) {
    const sign = ratingChange >= 0 ? "+" : "";
    text += `\n🏆 דירוג: ${newRating} (${sign}${ratingChange})`;
  }

  text += `\nhttps://price.etiel.dev/1v1`;
  return text;
}

/**
 * Generate share text for a player's profile.
 */
export function generateProfileShareText(
  tier: string,
  rating: number,
  wins: number,
  losses: number
): string {
  const total = wins + losses;
  const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;

  return `🏷️ הפרופיל שלי בנחש את המחיר!\n🏆 דרגה: ${tier} (${rating} נקודות)\n📊 יחס ניצחונות: ${winRate}%\nhttps://price.etiel.dev`;
}

/**
 * Share text using Web Share API (mobile) with clipboard fallback (desktop).
 * Returns true if shared via native dialog, false if copied to clipboard.
 */
export async function shareResult(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share({ text });
      return true;
    } catch {
      // User cancelled or share failed, fall through to clipboard
    }
  }

  if (typeof navigator !== "undefined" && navigator.clipboard) {
    await navigator.clipboard.writeText(text);
  }
  return false;
}
