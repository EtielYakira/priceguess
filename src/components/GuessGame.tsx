import type { FormEvent } from "react";
import { useEffect, useMemo, useState } from "react";
import { animated, useTransition } from "@react-spring/web";
import confetti from "canvas-confetti";
import { useWebHaptics } from "web-haptics/react";
import {
  useSpringIn,
  useScaleBounce,
  usePopIn,
  SPRING_CONFIGS,
} from "../hooks/useAnimations";
import ShareButton from "./ShareButton";
import { generateDailyShareText } from "../lib/share";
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
  const [isPricePopupOpen, setIsPricePopupOpen] = useState(false);
  const [isImageBroken, setIsImageBroken] = useState(false);
  const [alreadyPlayed, setAlreadyPlayed] = useState(false);

  const { trigger: haptic } = useWebHaptics({ showSwitch: false });

  // Track whether the game just finished this session (vs restored from storage)
  const [justFinished, setJustFinished] = useState(false);

  // ── B1: Restore daily game state from localStorage ──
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

  // ── Spring animations (all hoisted to top level) ──
  const cardSpring = useSpringIn(0);
  const gameAreaSpring = useSpringIn(150);
  const loginCtaSpring = useSpringIn(300);
  const [btnStyle, btnBounce] = useScaleBounce();
  const popupSpring = usePopIn(0);

  // Guess row transitions
  const guessTransitions = useTransition(attempts, {
    keys: (_item: GuessResult, index: number) => index,
    from: { opacity: 0, transform: "translateX(-20px) scale(0.95)" },
    enter: { opacity: 1, transform: "translateX(0px) scale(1)" },
    config: SPRING_CONFIGS.bouncy,
    trail: 50,
  });

  const remainingAttempts = MAX_ATTEMPTS - attempts.length;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (status !== "playing") {
      return;
    }

    const guessValue = Number(guessInput);
    if (!Number.isFinite(guessValue) || guessValue <= 0) {
      setError(t("game.invalidNumber"));
      return;
    }

    btnBounce();

    const normalizedGuess = roundToCents(guessValue);
    const normalizedTarget = roundToCents(targetPrice);
    const delta = normalizedGuess - normalizedTarget;
    const deltaPct = (delta / normalizedTarget) * 100;
    const isCorrect = Math.abs(delta) < 0.005;
    const proximity = Math.abs(deltaPct) <= 15 ? "near" : "far";
    const direction = delta < 0 ? "up" : "down";

    const result: GuessResult = {
      guessValue: normalizedGuess,
      deltaPct,
      direction,
      proximity,
      isCorrect,
    };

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

    // B1: Persist daily game state to localStorage
    try {
      localStorage.setItem(
        `priceguess_daily_${challengeDate}`,
        JSON.stringify({ attempts: nextAttempts, status: nextStatus })
      );
    } catch { /* quota exceeded etc */ }

    if (isLoggedIn) {
      await persistGuess({
        challengeDate,
        guessValue: normalizedGuess,
        attemptIndex: nextAttempts.length,
        isCorrect,
        deltaPct,
      });
    }
  };

  const statusMessage = useMemo(() => {
    if (status === "won") {
      return t("game.won");
    }
    if (status === "lost") {
      return t("game.lost", { price: targetPrice.toFixed(2) });
    }
    return null;
  }, [status, targetPrice]);

  useEffect(() => {
    if (status === "lost" && justFinished) {
      setIsPricePopupOpen(true);
    }
  }, [status, justFinished]);

  // Status message spring
  const statusSpring = usePopIn(200);

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      {/* Product Card */}
      <animated.header
        style={{
          ...cardSpring,
          border: "3px solid transparent",
          backgroundImage: "linear-gradient(var(--color-bg-card, white), var(--color-bg-card, white)), linear-gradient(135deg, #2563eb, #60a5fa, #2563eb)",
          backgroundOrigin: "border-box",
          backgroundClip: "padding-box, border-box",
        }}
        className="relative overflow-hidden rounded-3xl bg-white/90 dark:bg-slate-800/90 p-6 text-center shadow-xl backdrop-blur-md"
      >
        <div className="flex flex-col items-center gap-4">
          <div className="flex h-40 w-40 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-blue-50 to-blue-50 shadow-inner ring-2 ring-blue-100">
            {imageUrl && !isImageBroken ? (
              <img
                src={imageUrl}
                alt={itemName}
                className="h-full w-full rounded-2xl object-cover transition-transform duration-500 hover:scale-110"
                loading="lazy"
                onError={() => setIsImageBroken(true)}
              />
            ) : (
              <svg
                className="h-16 w-16 text-blue-300"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <path d="M16 10a4 4 0 01-8 0" />
              </svg>
            )}
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{itemName}</h2>
            {description && (
              <p className="text-sm text-slate-600 dark:text-slate-400">{description}</p>
            )}
            {unit && (
              <span className="inline-block rounded-full bg-gradient-to-r from-blue-100 to-blue-100 px-3 py-1 text-xs font-semibold text-blue-700 dark:text-blue-400">
                {unit}
              </span>
            )}
          </div>
        </div>
      </animated.header>

      {/* Game Area */}
      <animated.div
        style={gameAreaSpring}
        className="rounded-3xl bg-white/90 dark:bg-slate-800/90 p-6 text-center shadow-xl backdrop-blur-md"
      >
        {/* Attempts indicator */}
        <div className="flex flex-col items-center gap-2">
          <span className="text-sm font-medium text-slate-500 dark:text-slate-400">{t("game.attemptsRemaining")}</span>
          <div className="flex items-center gap-2.5" dir="ltr">
            {Array.from({ length: MAX_ATTEMPTS }).map((_, i) => (
              <span
                key={i}
                className={`h-3.5 w-3.5 rounded-full transition-all duration-500 ${
                  i < attempts.length
                    ? attempts[i].isCorrect
                      ? "bg-emerald-500 scale-125 shadow-md shadow-emerald-200"
                      : attempts[i].proximity === "near"
                        ? "bg-amber-400 scale-110 shadow-md shadow-amber-200"
                        : "bg-red-400 scale-110 shadow-md shadow-red-200"
                    : "bg-slate-200 dark:bg-slate-600"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Guess rows */}
        <div className="mt-6 space-y-3">
          {attempts.length === 0 ? (
            <p className="text-sm text-slate-400 dark:text-slate-500">
              {t("game.noGuessesYet", { max: MAX_ATTEMPTS })}
            </p>
          ) : (
            guessTransitions((style, attempt) => (
              <animated.div style={style}>
                <GuessRow attempt={attempt} />
              </animated.div>
            ))
          )}
        </div>

        {/* Input form */}
        <form className="mt-6 flex flex-col gap-3" onSubmit={handleSubmit}>
          <label className="text-sm font-medium text-slate-600 dark:text-slate-400">
            {t("game.guessPrompt")}
          </label>
          <div className="mx-auto flex w-full max-w-md items-center gap-3">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute top-1/2 start-4 -translate-y-1/2 text-lg font-semibold text-slate-400 dark:text-slate-500">
                ₪
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={guessInput}
                onChange={(event) => setGuessInput(event.target.value)}
                className="w-full rounded-2xl border-2 border-blue-200 dark:border-blue-700 bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 py-3 ps-10 pe-4 text-center text-lg shadow-sm transition-all duration-300 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:shadow-md disabled:bg-slate-50 dark:disabled:bg-slate-800"
                placeholder="14.90"
                disabled={status !== "playing"}
              />
            </div>
            <animated.button
              type="submit"
              style={btnStyle}
              className="rounded-2xl bg-gradient-to-r from-blue-600 to-blue-500 px-5 py-3 text-base font-bold text-white shadow-md transition-all duration-300 hover:from-blue-700 hover:to-blue-600 hover:shadow-lg active:scale-95 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-300 dark:disabled:bg-slate-600 disabled:shadow-none disabled:hover:scale-100"
              disabled={status !== "playing"}
            >
              {t("game.guessButton")}
            </animated.button>
          </div>
          {error && <p className="text-sm font-medium text-red-500">{error}</p>}
        </form>

        {/* Status message */}
        {statusMessage && (
          <animated.p
            style={statusSpring}
            className={`mt-5 rounded-2xl px-4 py-3 text-sm font-semibold ${
              status === "won"
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                : "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400"
            }`}
          >
            {statusMessage}
          </animated.p>
        )}

        {/* Share + Play 1v1 CTA after game ends */}
        {(status === "won" || status === "lost") && (
          <div className="mt-4 flex flex-col items-center gap-3">
            <ShareButton
              text={generateDailyShareText(attempts, status === "won", challengeDate)}
            />
            {alreadyPlayed && (
              <p className="text-xs text-slate-400 dark:text-slate-500">{t("game.alreadyPlayed")}</p>
            )}
            <a
              href="/1v1"
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-blue-500 px-5 py-2.5 text-sm font-bold text-white shadow-md transition-all hover:from-blue-700 hover:to-blue-600 hover:shadow-lg active:scale-95"
            >
              ⚔️ {t("game.playAgainCta")}
            </a>
          </div>
        )}
      </animated.div>

      {/* Loss popup */}
      {isPricePopupOpen && status === "lost" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-6 backdrop-blur-md">
          <animated.div
            style={popupSpring}
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-800 p-8 text-center shadow-2xl"
          >
            <p className="text-xs font-semibold tracking-widest text-slate-400 dark:text-slate-500">
              {t("game.correctPrice")}
            </p>
            <p className="mt-3 text-4xl font-bold bg-gradient-to-r from-blue-600 to-blue-500 bg-clip-text text-transparent">
              ₪{targetPrice.toFixed(2)}
            </p>
            {unit && (
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("game.perUnit", { unit })}</p>
            )}
            <button
              type="button"
              className="mt-6 w-full rounded-2xl bg-gradient-to-r from-blue-600 to-blue-500 px-4 py-3 text-sm font-bold text-white shadow-md transition-all duration-300 hover:from-blue-700 hover:to-blue-600 hover:shadow-lg active:scale-95"
              onClick={() => setIsPricePopupOpen(false)}
            >
              {t("game.closeButton")}
            </button>
          </animated.div>
        </div>
      )}

      {/* Login CTA */}
      {!isLoggedIn && (
        <animated.div
          style={loginCtaSpring}
          className="rounded-3xl border-2 border-dashed border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-900/30 p-5 text-center text-sm font-medium text-blue-700 dark:text-blue-400 transition-all duration-300 hover:border-blue-300 hover:bg-blue-50"
        >
          {t("game.loginCta")}
        </animated.div>
      )}
    </section>
  );
}

function GuessRow({ attempt }: { attempt: GuessResult }) {
  const isClose = attempt.proximity === "near";

  const cardStyle = attempt.isCorrect
    ? "border-emerald-200 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-900/30"
    : isClose
      ? "border-amber-200 bg-amber-50 dark:border-amber-700 dark:bg-amber-900/30"
      : "border-red-200 bg-red-50 dark:border-red-700 dark:bg-red-900/30";

  const label = attempt.isCorrect
    ? t("game.exact")
    : isClose
      ? t("game.close")
      : t("game.far");

  const labelColor = attempt.isCorrect
    ? "text-emerald-600"
    : isClose
      ? "text-amber-600"
      : "text-red-600";

  const indicatorClass = attempt.isCorrect
    ? "bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-emerald-200"
    : isClose
      ? "bg-gradient-to-br from-amber-300 to-amber-500 text-white shadow-amber-200"
      : "bg-gradient-to-br from-red-400 to-red-600 text-white shadow-red-200";

  const directionText = !attempt.isCorrect
    ? attempt.direction === "up"
      ? t("game.priceHigher")
      : t("game.priceLower")
    : null;

  return (
    <div
      className={`mx-auto flex w-full max-w-md items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 shadow-md transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 ${cardStyle}`}
    >
      <div className="text-start">
        <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
          ₪{attempt.guessValue.toFixed(2)}
        </p>
        <p className={`text-xs font-semibold ${labelColor}`}>
          {label}
          {directionText && (
            <span className="ms-1 font-normal text-slate-400 dark:text-slate-500">({directionText})</span>
          )}
        </p>
      </div>
      <span
        className={`${indicatorClass} flex h-10 w-10 items-center justify-center rounded-xl text-lg font-bold shadow-md`}
      >
        {attempt.isCorrect ? "✓" : attempt.direction === "up" ? "↑" : "↓"}
      </span>
    </div>
  );
}

async function persistGuess(payload: {
  challengeDate: string;
  guessValue: number;
  attemptIndex: number;
  isCorrect: boolean;
  deltaPct: number;
}) {
  try {
    await fetch("/api/guess", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Ignore persistence errors for gameplay flow.
  }
}

function triggerConfetti() {
  confetti({
    particleCount: 80,
    spread: 60,
    origin: { y: 0.7 },
    colors: ["#2563eb", "#60a5fa", "#f59e0b", "#10b981", "#3b82f6"],
  });
  setTimeout(() => {
    confetti({
      particleCount: 60,
      spread: 100,
      origin: { y: 0.6, x: 0.3 },
      colors: ["#2563eb", "#60a5fa", "#f59e0b"],
    });
    confetti({
      particleCount: 60,
      spread: 100,
      origin: { y: 0.6, x: 0.7 },
      colors: ["#10b981", "#3b82f6", "#f59e0b"],
    });
  }, 300);
}

function roundToCents(value: number) {
  return Math.round(value * 100) / 100;
}
