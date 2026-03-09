import { MAX_ATTEMPTS } from "./protocol";

export class BotPlayer {
  private targetPrice: number;
  private isRanked: boolean;
  private attempts: number[] = [];
  private low: number;
  private high: number;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private stopped = false;

  constructor(targetPrice: number, isRanked = false) {
    this.targetPrice = targetPrice;
    this.isRanked = isRanked;

    if (isRanked) {
      this.low = targetPrice * 0.5;
      this.high = targetPrice * 1.5;
    } else {
      this.low = targetPrice * 0.3;
      this.high = targetPrice * 2.0;
    }
  }

  start(onGuess: (value: number) => void): void {
    this.scheduleNext(onGuess);
  }

  stop(): void {
    this.stopped = true;
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
  }

  private scheduleNext(onGuess: (value: number) => void): void {
    if (this.stopped || this.attempts.length >= MAX_ATTEMPTS) return;

    // Ranked bot: 2-5s delay. Casual bot: 3-7s delay
    const minDelay = this.isRanked ? 2000 : 3000;
    const maxExtra = this.isRanked ? 3000 : 4000;
    const delay = minDelay + Math.random() * maxExtra;
    const timer = setTimeout(() => {
      if (this.stopped || this.attempts.length >= MAX_ATTEMPTS) return;

      const guess = this.generateGuess();
      this.attempts.push(guess);

      // Update bounds based on guess vs target
      if (guess < this.targetPrice) {
        this.low = Math.max(this.low, guess);
      } else {
        this.high = Math.min(this.high, guess);
      }

      onGuess(guess);
      this.scheduleNext(onGuess);
    }, delay);

    this.timers.push(timer);
  }

  private generateGuess(): number {
    const attemptNum = this.attempts.length;

    if (this.isRanked) {
      return this.generateRankedGuess(attemptNum);
    }

    return this.generateCasualGuess(attemptNum);
  }

  // ── Ranked Bot: Finishes in 3-5 guesses, smart binary search ──
  private generateRankedGuess(attemptNum: number): number {
    if (attemptNum === 0) {
      // First guess: somewhat off (65-135% of target)
      const factor = 0.65 + Math.random() * 0.7;
      return roundToRealistic(this.targetPrice * factor);
    }

    if (attemptNum === 1) {
      // Second guess: moderate binary search
      const mid = (this.low + this.high) / 2;
      const range = this.high - this.low;
      const noise = (Math.random() - 0.5) * range * 0.12;
      return roundToRealistic(mid + noise);
    }

    // Attempts 2+: converging, with chance of exact hit
    const targetAttempt = 2 + Math.floor(Math.random() * 3); // aim to hit on attempt 2, 3, or 4

    if (attemptNum >= targetAttempt) {
      // Go for exact with tiny noise
      const tiny = (Math.random() - 0.5) * this.targetPrice * 0.002;
      return roundToRealistic(this.targetPrice + tiny);
    }

    // Still narrowing
    const mid = (this.low + this.high) / 2;
    const range = this.high - this.low;
    const noiseFactor = 0.06 / attemptNum;
    const noise = (Math.random() - 0.5) * range * noiseFactor;
    return roundToRealistic(mid + noise);
  }

  // ── Casual Bot: More erratic, finishes in 4-6 guesses ──
  private generateCasualGuess(attemptNum: number): number {
    if (attemptNum === 0) {
      // First guess: intentionally off. Pick randomly in 40-160% range
      const factor = 0.4 + Math.random() * 1.2;
      return roundToRealistic(this.targetPrice * factor);
    }

    // Subsequent guesses: binary search toward target with some noise
    const mid = (this.low + this.high) / 2;
    const range = this.high - this.low;

    // Noise factor shrinks: 20% -> 12% -> 7% -> 3% -> 1%
    const noiseFactor = 0.2 / (attemptNum * 0.8 + 1);
    const noise = (Math.random() - 0.5) * range * noiseFactor;

    // Small chance of getting exact on later attempts
    if (attemptNum >= 3 && Math.random() < 0.2) {
      const tiny = (Math.random() - 0.5) * this.targetPrice * 0.004;
      return roundToRealistic(this.targetPrice + tiny);
    }

    return roundToRealistic(mid + noise);
  }
}

/**
 * Round a price to a realistic Israeli price ending:
 * - Full shekel (xx.00) — 30%
 * - .90 ending (xx.90)  — 40%
 * - .50 ending (xx.50)  — 20%
 * - Exact cents (xx.yy)  — 10% (for very close guesses)
 */
function roundToRealistic(value: number): number {
  if (value <= 0) return 1.00;

  const wholePart = Math.floor(value);
  const fraction = value - wholePart;
  const roll = Math.random();

  if (roll < 0.30) {
    // Full shekel
    return fraction >= 0.5 ? wholePart + 1 : wholePart;
  } else if (roll < 0.70) {
    // .90 ending
    return fraction >= 0.95 ? wholePart + 1.90 : wholePart + 0.90;
  } else if (roll < 0.90) {
    // .50 ending
    return fraction >= 0.75 ? wholePart + 1.50 : wholePart + 0.50;
  } else {
    // Keep original cents (rounded to 2 decimal places)
    return Math.round(value * 100) / 100;
  }
}
