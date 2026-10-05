import type { FormEvent } from "react";
import { useEffect, useMemo, useState } from "react";
import { animated } from "@react-spring/web";
import confetti from "canvas-confetti";
import { useWebHaptics } from "web-haptics/react";
import {
  useSpringIn,
  usePopIn,
  useCountUp,
} from "../hooks/useAnimations";
import ShareButton from "./ShareButton";
import ImageShareButton from "./ImageShareButton";
import ConveyorStage from "./ConveyorStage";
import VerdictBanner from "./VerdictBanner";
import { generateDailyShareText } from "../lib/share";
import { getVerdict } from "../lib/verdict";
import { getCostOfLivingLabel, type MeterTone } from "../lib/cost-of-living";
import { t } from "../i18n/t";

type GuessResult = {
  guessValue: number;
  deltaPct: number;
  direction: "up" | "down";
  proximity: "near" | "far";
  isCorrect: boolean;
};

type GuessGameProps = {
  itemName: string;
  description: string | null;
  imageUrl: string | null;
  unit: string | null;
  targetPrice: number;
  challengeDate: string;
  isLoggedIn: boolean;
};

const MAX_ATTEMPTS = 6;

export default function GuessGame({
  itemName,
  description,
  imageUrl,
  unit,
  targetPrice,
  challengeDate,
  isLoggedIn,
}: GuessGameProps) {
  const [guessInput, setGuessInput] = useState("");
  const [attempts, setAttempts] = useState<GuessResult[]>([]);
  const [status, setStatus] = useState<"playing" | "won" | "lost">("playing");
  const [error, setError] = useState<string | null>(null);
  const [isImageBroken, setIsImageBroken] = useState(false);
  const [alreadyPlayed, setAlreadyPlayed] = useState(false);
  const [shake, setShake] = useState(false);
  const [stamping, setStamping] = useState(false);

  // Wordle-style shake on invalid input — auto-clears after the animation.
  const triggerShake = () => {
    setShake(true);
    window.setTimeout(() => setShake(false), 520);
  };

  // "Ka-ching" stamp press on a valid guess — auto-clears after the animation.
  const triggerStamp = () => {
    setStamping(true);
    window.setTimeout(() => setStamping(false), 300);
  };

  const { trigger: haptic } = useWebHaptics({ showSwitch: false });
  const [, setJustFinished] = useState(false);

  // ── Restore daily game state from localStorage ──
  useEffect(() => {
    const storageKey = `priceguess_daily_${challengeDate}`;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const data = JSON.parse(saved) as { attempts: GuessResult[]; status: "playing" | "won" | "lost" };
        if (data.status === "won" || data.status === "lost") {
          setAttempts(data.attempts);
          setStatus(data.status);
          setAlreadyPlayed(true);
        } else if (data.attempts?.length > 0) {
          setAttempts(data.attempts);
        }
      }
    } catch { /* ignore corrupt data */ }
  }, [challengeDate]);

  // ── Spring animations ──
  const cardSpring = useSpringIn(0);
  const gameAreaSpring = useSpringIn(100);
  const loginCtaSpring = useSpringIn(200);
  const statusSpring = usePopIn(200);

  // ── Latest verdict for bombastic banner ──
  const latestAttempt = attempts[attempts.length - 1] ?? null;
  const verdict = useMemo(() => {
    if (!latestAttempt) return null;
    return getVerdict({
      deltaPct: latestAttempt.deltaPct,
      direction: latestAttempt.direction,
      isCorrect: latestAttempt.isCorrect,
      isLost: status === "lost",
      seed: `${challengeDate}:${attempts.length}`,
    });
  }, [latestAttempt, status, challengeDate, attempts.length]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (status !== "playing") return;

    const guessValue = Number(guessInput);
    if (!Number.isFinite(guessValue) || guessValue <= 0) {
      setError(t("game.invalidNumber"));
      triggerShake();
      haptic("error");
      return;
    }

    triggerStamp();

    const normalizedGuess = roundToCents(guessValue);
    const normalizedTarget = roundToCents(targetPrice);
    const delta = normalizedGuess - normalizedTarget;
    const deltaPct = (delta / normalizedTarget) * 100;
    const isCorrect = Math.abs(delta) < 0.005;
    const proximity = Math.abs(deltaPct) <= 15 ? "near" : "far";
    const direction = delta < 0 ? "up" : "down";

    const result: GuessResult = { guessValue: normalizedGuess, deltaPct, direction, proximity, isCorrect };
    const nextAttempts = [...attempts, result];
    setAttempts(nextAttempts);
    setGuessInput("");

    let nextStatus: "playing" | "won" | "lost" = "playing";
    if (isCorrect) {
      nextStatus = "won";
      setStatus("won");
      setJustFinished(true);
      haptic("success");
      triggerConfetti();
    } else if (nextAttempts.length >= MAX_ATTEMPTS) {
      nextStatus = "lost";
      setStatus("lost");
      setJustFinished(true);
      haptic("error");
    } else {
      haptic(proximity === "near" ? "light" : "warning");
    }

    try {
      localStorage.setItem(`priceguess_daily_${challengeDate}`, JSON.stringify({ attempts: nextAttempts, status: nextStatus }));
    } catch { /* quota exceeded */ }

    if (isLoggedIn) {
      const dbChallengeDate = challengeDate.replace(/^archive_/, "");
      await persistGuess({ challengeDate: dbChallengeDate, guessValue: normalizedGuess, attemptIndex: nextAttempts.length, isCorrect, deltaPct });
    }
  };

  const shareText = generateDailyShareText(attempts, status === "won", challengeDate);
  const revealing = status === "won" || status === "lost";

  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-3">
      {/* ── Product Card (compact, horizontal) ── */}
      <ConveyorStage>
        <animated.header
          style={cardSpring}
          className="relative overflow-hidden rounded-2xl border-2 border-neon bg-[var(--color-bg-card-solid)] dark:bg-surface p-3 sm:p-4 shadow-lg neon-glow"
        >
          <div className="flex items-center gap-3">
            {/* Product image with scanner overlay on load */}
            <div className={`scanner-overlay flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--color-bg-subtle)] dark:bg-[var(--color-bg-elevated)] shadow-inner ring-1 ring-[var(--color-border)] dark:ring-[var(--color-border-card)] transition-all duration-300 ${
              revealing ? "h-24 w-24 sm:h-28 sm:w-28" : "h-20 w-20 sm:h-24 sm:w-24"
            }`}>
              {imageUrl && !isImageBroken ? (
                <img src={imageUrl} alt={itemName} className="h-full w-full rounded-xl object-cover" loading="lazy" onError={() => setIsImageBroken(true)} />
              ) : (
                <svg className="h-10 w-10 text-[var(--color-text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z" />
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <path d="M16 10a4 4 0 01-8 0" />
                </svg>
              )}
            </div>
            <div className="flex flex-col items-start gap-0.5 min-w-0">
              <h2 className={`font-bold leading-tight text-[var(--color-text-primary)] line-clamp-2 transition-all duration-300 ${
                revealing ? "text-lg sm:text-xl" : "text-sm sm:text-base"
              }`}>{itemName}</h2>
              {description && <p className={`text-[var(--color-text-secondary)] line-clamp-1 ${
                revealing ? "text-xs sm:text-sm" : "text-[11px]"
              }`}>{description}</p>}
              {unit && (
                <span className={`mt-0.5 inline-block rounded-full bg-neon/15 px-2 py-0.5 font-bold text-[color:var(--color-accent)] ${
                  revealing ? "text-xs" : "text-[10px]"
                }`}>{unit}</span>
              )}
            </div>
          </div>
          {/* Decorative bottom stripe — lime price-ticker accent */}
          <div className="absolute bottom-0 left-0 right-0 flex h-1">
            <div className="flex-1 bg-neon" />
            <div className="flex-1 bg-blue-500" />
            <div className="flex-1 bg-neon" />
            <div className="flex-1 bg-blue-500" />
            <div className="flex-1 bg-neon" />
          </div>
        </animated.header>
      </ConveyorStage>

      {/* ── Game Area ── */}
      <animated.div
        style={gameAreaSpring}
        className="rounded-2xl bg-[var(--color-bg-card-solid)] dark:bg-[var(--color-bg-card)] p-3 sm:p-4 shadow-lg backdrop-blur-md"
      >
        {/* Compact attempt dots */}
        <div className="mb-2 flex items-center justify-between px-0.5">
          <span className="text-[10px] font-bold text-[var(--color-text-muted)] tracking-wider uppercase">
            {t("game.attemptsRemaining")}
          </span>
          <div className="flex items-center gap-1">
            {Array.from({ length: MAX_ATTEMPTS }).map((_, i) => (
              <span
                key={i}
                className={`h-2 w-2 rounded-full transition-all duration-300 ${
                  i < attempts.length
                    ? attempts[i].isCorrect
                      ? "bg-emerald-500 scale-125"
                      : attempts[i].proximity === "near"
                        ? "bg-amber-400 scale-110"
                        : "bg-red-400 scale-110"
                    : i === attempts.length && status === "playing"
                      ? "bg-neon animate-pulse shadow-[0_0_8px_var(--color-accent-glow)]"
                      : "bg-[var(--color-border-input)] dark:bg-[var(--color-border)]"
                }`}
              />
            ))}
          </div>
        </div>

        {/* 6 Guess Slots — compact, tight spacing */}
        <div className="space-y-1.5">
          {Array.from({ length: MAX_ATTEMPTS }).map((_, i) => {
            const attempt = attempts[i];
            const isActive = i === attempts.length && status === "playing";

            if (attempt) {
              return <CompactGuessRow key={i} attempt={attempt} index={i + 1} />;
            }

            return (
              <div
                key={i}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 transition-all duration-200 ${
                  isActive
                    ? "border-neon bg-neon/10 neon-glow"
                    : "border-dashed border-slate-200 dark:border-slate-700 bg-transparent"
                }`}
              >
                <span className={`text-sm font-mono font-bold ${
                  isActive ? "text-[color:var(--color-accent)]" : "text-[var(--color-border-input)] dark:text-[var(--color-border)]"
                }`}>
                  ₪—.——
                </span>
                <span className={`flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold ${
                  isActive
                    ? "bg-neon text-neon-ink"
                    : "bg-[var(--color-bg-subtle)] dark:bg-[var(--color-bg-elevated)] text-[var(--color-text-muted)]"
                }`}>
                  {i + 1}
                </span>
              </div>
            );
          })}
        </div>

        {/* Bombastic verdict — shown after each guess while playing */}
        {verdict && status === "playing" && (
          <div className="mt-2.5">
            <VerdictBanner verdict={verdict} compact />
          </div>
        )}

        {/* Input — inline, compact */}
        {status === "playing" && (
          <form
            className={`mt-2.5 flex items-center gap-2 ${shake ? "animate-wordle-shake" : ""}`}
            onSubmit={handleSubmit}
          >
            <div className="relative flex-1">
              <span className="pointer-events-none absolute top-1/2 start-3 -translate-y-1/2 font-mono text-base font-bold text-[color:var(--color-accent)]">₪</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={guessInput}
                onChange={(event) => setGuessInput(event.target.value)}
                aria-label={t("game.guessPrompt")}
                className="h-12 w-full rounded-xl border-2 border-[var(--color-border-input)] bg-[var(--color-bg-input)] text-[var(--color-text-primary)] ps-8 pe-2 text-center font-mono text-base font-extrabold shadow-sm transition-all focus:border-neon focus:outline-none focus:ring-2 focus:ring-[color:var(--color-accent-glow)]"
                placeholder="14.90"
                autoFocus
              />
            </div>
            <button
              type="submit"
              className={`btn-tag h-12 min-w-[88px] shrink-0 text-base ${stamping ? "is-stamping" : ""}`}
            >
              {t("game.guessButton")}
            </button>
          </form>
        )}
        {error && <p className="mt-1 text-center text-[10px] font-medium text-red-500 dark:text-red-400">{error}</p>}

        {/* Result — printed thermal receipt */}
        {status === "won" && (
          <animated.div style={statusSpring} className="mt-2.5">
            <ReceiptReveal
              tone="win"
              heading={t("game.won")}
              emoji="🎉"
              targetPrice={targetPrice}
              unit={unit}
              itemName={itemName}
              challengeDate={challengeDate}
              verdict={verdict}
            />
          </animated.div>
        )}
        {status === "lost" && (
          <animated.div style={statusSpring} className="mt-2.5">
            <ReceiptReveal
              tone="lose"
              heading={t("game.correctPrice")}
              emoji="🧾"
              targetPrice={targetPrice}
              unit={unit}
              itemName={itemName}
              challengeDate={challengeDate}
              verdict={verdict}
            />
          </animated.div>
        )}

        {/* Share + CTA */}
        {revealing && (
          <div className="mt-3 flex flex-col items-center gap-2">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <ShareButton text={shareText} />
              <ImageShareButton
                itemName={itemName}
                unit={unit}
                imageUrl={imageUrl && !isImageBroken ? imageUrl : null}
                targetPrice={targetPrice}
                attempts={attempts.map((a) => ({ isCorrect: a.isCorrect, proximity: a.proximity }))}
                status={status as "won" | "lost"}
                challengeDate={challengeDate}
                verdictText={verdict ? t(verdict.i18nKey) : ""}
                shareText={shareText}
              />
            </div>
            {alreadyPlayed && <p className="text-[10px] text-slate-400 dark:text-slate-500">{t("game.alreadyPlayed")}</p>}
            <a href="/1v1" className="btn-tag text-xs">
              ⚔️ {t("game.playAgainCta")}
            </a>
          </div>
        )}
      </animated.div>

      {/* Login CTA */}
      {!isLoggedIn && (
        <animated.div
          style={loginCtaSpring}
          className="rounded-xl border-2 border-dashed border-neon/30 bg-neon/5 p-3 text-center text-xs font-semibold text-[color:var(--color-accent)]"
        >
          {t("game.loginCta")}
        </animated.div>
      )}
    </section>
  );
}

/* ── Price ticker reveal — spring count-up (stiffness 100, damping 15) ── */
function RevealPrice({ price, className }: { price: number; className?: string }) {
  const val = useCountUp(price, { decimals: 2, config: { tension: 100, friction: 15 } });
  return (
    <animated.p className={className}>
      ₪<animated.span>{val}</animated.span>
    </animated.p>
  );
}

/* ── Printed thermal-receipt reveal — torn edges, barcode, count-up total ── */
function ReceiptReveal({
  tone,
  heading,
  emoji,
  targetPrice,
  unit,
  itemName,
  challengeDate,
  verdict,
}: {
  tone: "win" | "lose";
  heading: string;
  emoji: string;
  targetPrice: number;
  unit: string | null;
  itemName: string;
  challengeDate: string;
  verdict: ReturnType<typeof getVerdict> | null;
}) {
  const isWin = tone === "win";
  const dateLabel = challengeDate.replace(/^archive_/, "");
  const glow = isWin
    ? "drop-shadow(0 0 22px var(--color-accent-glow))"
    : "drop-shadow(0 0 16px rgba(248,113,113,0.4))";
  const ink = isWin ? "text-[color:var(--color-accent)]" : "text-red-500 dark:text-red-400";
  const headingCls = isWin ? "neon-text" : "text-red-600 dark:text-red-400";
  const priceCls = isWin
    ? "neon-text"
    : "text-red-600 dark:text-red-300 [text-shadow:0_0_18px_rgba(248,113,113,0.4)]";
  const ruleStyle = isWin ? undefined : { borderColor: "rgba(248,113,113,0.45)" };
  const barcodeCls = isWin ? "text-[color:var(--color-accent)]" : "text-slate-400 dark:text-slate-500";

  return (
    <div className={`mx-auto max-w-xs ${isWin ? "animate-kaching" : "animate-sticker-peel"}`} style={{ filter: glow }}>
      <div className="receipt receipt-print px-6 pb-5 pt-6 text-center">
        <p className={`font-mono text-[10px] uppercase tracking-[0.28em] opacity-80 ${ink}`}>
          {t("game.receiptLabel")}
        </p>
        <div className="mt-1 text-3xl leading-none">{emoji}</div>
        <h3 className={`mt-1 font-display text-2xl sm:text-3xl font-black uppercase tracking-tight ${headingCls}`}>
          {heading}
        </h3>

        <hr className="receipt-rule my-3" style={ruleStyle} />

        <div className="flex items-baseline justify-between gap-2 text-start">
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">{itemName}</span>
          {unit && (
            <span className="shrink-0 font-mono text-[10px] text-slate-400 dark:text-slate-500">
              {t("game.perUnit", { unit })}
            </span>
          )}
        </div>

        <p className={`mt-3 font-mono text-[10px] uppercase tracking-[0.2em] opacity-70 ${ink}`}>
          {t("game.receiptTotal")}
        </p>
        <RevealPrice
          price={targetPrice}
          className={`mt-0.5 font-mono text-6xl sm:text-7xl font-extrabold leading-none tracking-tight ${priceCls}`}
        />

        {verdict && (
          <div className="mt-3">
            <VerdictBanner verdict={verdict} />
          </div>
        )}

        <hr className="receipt-rule my-3" style={ruleStyle} />
        <div className={`barcode mx-auto w-3/4 ${barcodeCls}`} aria-hidden="true" />
        <p className="mt-2 font-mono text-[9px] tracking-wider text-slate-400 dark:text-slate-500">
          {dateLabel} · {t("game.receiptThanks")}
        </p>
      </div>
    </div>
  );
}

/* ── Compact Guess Row ── */
function CompactGuessRow({ attempt, index }: { attempt: GuessResult; index: number }) {
  const isClose = attempt.proximity === "near";

  const bgClass = attempt.isCorrect
    ? "border-emerald-300 bg-emerald-50 dark:border-emerald-600 dark:bg-emerald-900/30"
    : isClose
      ? "border-amber-300 bg-amber-50 dark:border-amber-600 dark:bg-amber-900/30"
      : "border-red-300 bg-red-50 dark:border-red-600 dark:bg-red-900/30";

  const labelColor = attempt.isCorrect
    ? "text-emerald-600 dark:text-emerald-400"
    : isClose
      ? "text-amber-600 dark:text-amber-400"
      : "text-red-600 dark:text-red-400";

  const indicatorClass = attempt.isCorrect
    ? "bg-emerald-500 text-white"
    : isClose
      ? "bg-amber-400 text-white"
      : "bg-red-500 text-white";

  const label = attempt.isCorrect ? t("game.exact") : isClose ? t("game.close") : t("game.far");
  const directionText = !attempt.isCorrect
    ? attempt.direction === "up" ? t("game.priceHigher") : t("game.priceLower")
    : null;

  const meter = getCostOfLivingLabel({
    deltaPct: attempt.deltaPct,
    direction: attempt.direction,
    isCorrect: attempt.isCorrect,
  });
  const meterToneClass = meterPillClass(meter.tone);

  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 shadow-sm transition-all duration-200 ${bgClass}`}
      style={{ animation: "price-slap 0.42s cubic-bezier(0.34, 1.56, 0.64, 1) both" }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${indicatorClass}`}>
          {attempt.isCorrect ? "✓" : attempt.direction === "up" ? "↑" : "↓"}
        </span>
        <div className="text-start min-w-0">
          <p className="text-sm font-bold text-[var(--color-text-primary)] font-mono">₪{attempt.guessValue.toFixed(2)}</p>
          <p className={`text-[10px] font-semibold leading-tight ${labelColor}`}>
            {label}
            {directionText && <span className="ms-1 font-normal text-[var(--color-text-muted)]">({directionText})</span>}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <span
          className={`rounded-full px-2 py-1 text-[10px] font-bold whitespace-nowrap ${meterToneClass}`}
          title={t(meter.i18nKey)}
        >
          {t(meter.i18nKey)}
        </span>
        <span className="text-[10px] font-bold text-[var(--color-text-muted)]">#{index}</span>
      </div>
    </div>
  );
}

function meterPillClass(tone: MeterTone): string {
  switch (tone) {
    case "win":
      return "bg-emerald-500 text-white";
    case "near":
      return "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200";
    case "far":
      return "bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200";
  }
}

async function persistGuess(payload: {
  challengeDate: string;
  guessValue: number;
  attemptIndex: number;
  isCorrect: boolean;
  deltaPct: number;
}) {
  try {
    await fetch("/api/guess", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  } catch { /* Ignore persistence errors */ }
}

function triggerConfetti() {
  const bodega = ["#ccff00", "#aadb00", "#2563eb", "#60a5fa", "#ffffff"];
  confetti({ particleCount: 90, spread: 65, origin: { y: 0.7 }, colors: bodega });
  setTimeout(() => {
    confetti({ particleCount: 65, spread: 110, origin: { y: 0.6, x: 0.25 }, colors: ["#ccff00", "#aadb00", "#60a5fa"] });
    confetti({ particleCount: 65, spread: 110, origin: { y: 0.6, x: 0.75 }, colors: ["#2563eb", "#ccff00", "#ffffff"] });
  }, 280);
}

function roundToCents(value: number) {
  return Math.round(value * 100) / 100;
}
