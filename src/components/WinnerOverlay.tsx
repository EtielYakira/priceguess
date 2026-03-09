import { animated, useTrail } from "@react-spring/web";
import { getTierByKey } from "../lib/tiers";
import {
  usePopIn,
  usePulseLoop,
  useCountUp,
  useSlideIn,
  SPRING_CONFIGS,
} from "../hooks/useAnimations";
import ShareButton from "./ShareButton";
import { generate1v1ShareText } from "../lib/share";
import { t } from "../i18n/t";

type GuessResult = {
  guessValue: number;
  deltaPct: number;
  direction: "up" | "down";
  proximity: "near" | "far";
  isCorrect: boolean;
  attemptIndex: number;
};

type GameVariant = "classic" | "best_of_3" | "best_of_5" | "picture_match";

type GameOverData = {
  gameVariant?: GameVariant;
  winner: string | null;
  winReason: string;
  targetPrice: number;
  yourAttempts: GuessResult[];
  opponentAttempts: GuessResult[];
  finalScores?: Record<string, number>;
  ratingChange?: number;
  newRating?: number;
  newTier?: string;
  promoted?: boolean;
};

export default function WinnerOverlay({
  gameOver,
  myPlayerId,
  opponentName,
  rematchState = "none",
  onRematchRequest,
  isBotMatch = false,
}: {
  gameOver: GameOverData;
  myPlayerId: string;
  opponentName: string;
  rematchState?: "none" | "requested" | "opponent_requested";
  onRematchRequest?: () => void;
  isBotMatch?: boolean;
}) {
  const isTimeout = gameOver.winReason === "timeout" || gameOver.winner === null;
  const iWon = !isTimeout && gameOver.winner === myPlayerId;
  const isPictureMatch = gameOver.gameVariant === "picture_match";
  const isMultiRound = gameOver.gameVariant === "best_of_3" || gameOver.gameVariant === "best_of_5";

  const variantLabels: Record<string, string> = {
    classic: "",
    best_of_3: t("multiplayer.bestOf3"),
    best_of_5: t("multiplayer.bestOf5"),
    picture_match: t("multiplayer.pictureMatch"),
  };

  const winReasonText: Record<string, string> = {
    correct: iWon ? t("winner.correctGuess") : t("winner.opponentCorrect"),
    closest: iWon ? t("winner.closestWin") : t("winner.closestLoss"),
    opponent_exhausted: iWon
      ? t("winner.opponentExhaustedWin")
      : t("winner.opponentExhaustedLoss"),
    opponent_disconnected: iWon
      ? t("winner.opponentDisconnectedWin")
      : t("winner.opponentDisconnectedLoss"),
    timeout: t("winner.timeout"),
  };

  const hasRatingChange =
    !isTimeout && gameOver.ratingChange !== undefined && gameOver.ratingChange !== null;
  const tierInfo = gameOver.newTier
    ? getTierByKey(gameOver.newTier)
    : null;

  // Final scores for multi-round
  const myScore = gameOver.finalScores?.[myPlayerId] ?? 0;
  const opponentId = Object.keys(gameOver.finalScores || {}).find((id) => id !== myPlayerId);
  const opponentScore = opponentId ? (gameOver.finalScores?.[opponentId] ?? 0) : 0;

  // ── Spring animations ──
  const modalSpring = usePopIn(0);
  const emojiPulse = usePulseLoop();
  const ratingSpring = useSlideIn("right", 300);
  const ratingCountUp = useCountUp(gameOver.newRating ?? 0, { decimals: 0 });

  // Staggered button entrance
  const buttonCount = (onRematchRequest ? 1 : 0) + 1; // rematch + back
  const buttonTrail = useTrail(buttonCount, {
    from: { opacity: 0, transform: "translateY(15px)" },
    to: { opacity: 1, transform: "translateY(0px)" },
    config: SPRING_CONFIGS.snappy,
    delay: 400,
  });

  // Timeout / draw UI
  if (isTimeout) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-6 backdrop-blur-md">
        <animated.div
          style={modalSpring}
          className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-800 p-8 text-center shadow-2xl"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-3xl shadow-lg">
            ⚠️
          </div>
          <h2 className="mt-4 text-2xl font-bold text-amber-600">
            {t("winner.timeout")}
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {t("winner.timeoutDesc")}
          </p>
          <a
            href="/1v1"
            className="mt-6 inline-block w-full rounded-2xl bg-gradient-to-r from-blue-600 to-blue-500 px-4 py-3 text-sm font-bold text-white shadow-md transition-all hover:from-blue-700 hover:to-blue-600 hover:shadow-lg active:scale-95"
          >
            {t("multiplayer.back")}
          </a>
        </animated.div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-6 backdrop-blur-md">
      <animated.div
        style={modalSpring}
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-800 p-8 text-center shadow-2xl"
      >
        {/* Winner/Loser emoji */}
        <animated.div
          style={emojiPulse}
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl text-3xl shadow-lg ${
            iWon
              ? "bg-gradient-to-br from-emerald-400 to-emerald-600"
              : "bg-gradient-to-br from-red-400 to-red-600"
          }`}
        >
          {iWon ? "🏆" : "😢"}
        </animated.div>

        <h2
          className={`mt-4 text-2xl font-bold ${
            iWon ? "text-emerald-600" : "text-red-600"
          }`}
        >
          {iWon ? t("winner.youWon") : t("winner.youLost")}
        </h2>

        {/* Variant label */}
        {gameOver.gameVariant && variantLabels[gameOver.gameVariant] && (
          <span className="mt-2 inline-block rounded-full bg-purple-100 dark:bg-purple-900/30 px-3 py-1 text-xs font-bold text-purple-700 dark:text-purple-300">
            {variantLabels[gameOver.gameVariant]}
          </span>
        )}

        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          {winReasonText[gameOver.winReason] || t("game.gameEnded")}
        </p>

        {/* Match Score for multi-round */}
        {(isMultiRound || isPictureMatch) && gameOver.finalScores && (
          <div className="mt-4 rounded-2xl bg-slate-50 dark:bg-slate-700 p-4">
            <p className="text-xs font-semibold tracking-widest text-slate-400 dark:text-slate-500 mb-2">
              {t("winner.finalScore")}
            </p>
            <div className="flex items-center justify-center gap-4">
              <div className="text-center">
                <p className="text-xs font-bold text-blue-600">{t("game.you")}</p>
                <p className="text-3xl font-black text-slate-900 dark:text-slate-100">{myScore}</p>
              </div>
              <span className="text-2xl font-bold text-slate-300">-</span>
              <div className="text-center">
                <p className="text-xs font-bold text-blue-600">{opponentName}</p>
                <p className="text-3xl font-black text-slate-900 dark:text-slate-100">{opponentScore}</p>
              </div>
            </div>
          </div>
        )}

        {/* Rating Change (ranked mode only) */}
        {hasRatingChange && tierInfo && (
          <animated.div
            style={{
              ...ratingSpring,
              background: `linear-gradient(135deg, ${tierInfo.gradientFrom}15, ${tierInfo.gradientTo}15)`,
              border: `2px solid ${tierInfo.gradientFrom}30`,
            }}
            className="mt-4 rounded-2xl p-3"
          >
            <div className="flex items-center justify-center gap-3">
              <span className="text-2xl">{tierInfo.emoji}</span>
              <div className="flex flex-col items-start">
                <span className={`text-xs font-bold ${tierInfo.color}`}>
                  {tierInfo.nameHe}
                </span>
                <div className="flex items-center gap-2">
                  <animated.span className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {ratingCountUp}
                  </animated.span>
                  <span
                    className={`text-sm font-bold ${
                      gameOver.ratingChange! >= 0
                        ? "text-emerald-600"
                        : "text-red-600"
                    }`}
                  >
                    {gameOver.ratingChange! >= 0 ? "+" : ""}
                    {gameOver.ratingChange}
                  </span>
                </div>
              </div>
            </div>
            {gameOver.promoted && (
              <p
                className="mt-2 text-sm font-bold"
                style={{ color: tierInfo.gradientFrom }}
              >
                🎉 {t("winner.promoted")}
              </p>
            )}
          </animated.div>
        )}

        {/* Target Price — only show for classic/best_of modes (not picture match) */}
        {!isPictureMatch && gameOver.targetPrice > 0 && (
          <div className="mt-6 rounded-2xl bg-slate-50 dark:bg-slate-700 p-4">
            <p className="text-xs font-semibold tracking-widest text-slate-400 dark:text-slate-500">
              {t("game.correctPrice")}
            </p>
            <p className="mt-1 text-3xl font-bold bg-gradient-to-r from-blue-600 to-blue-500 bg-clip-text text-transparent">
              ₪{gameOver.targetPrice.toFixed(2)}
            </p>
          </div>
        )}

        {/* Score comparison — only for classic mode with actual guesses */}
        {!isPictureMatch && !isMultiRound && (gameOver.yourAttempts.length > 0 || gameOver.opponentAttempts.length > 0) && (
          <>
            <div className="mt-6 grid grid-cols-2 gap-4 text-center">
              <div className="rounded-2xl bg-blue-50 dark:bg-blue-900/30 p-3">
                <p className="text-xs font-bold text-blue-600">{t("game.you")}</p>
                <p className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
                  {t("winner.attempts", { count: gameOver.yourAttempts.length })}
                </p>
                {gameOver.yourAttempts.length > 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t("winner.closest")}{" "}
                    {Math.min(
                      ...gameOver.yourAttempts.map((a) => Math.abs(a.deltaPct)),
                    ).toFixed(1)}
                    %
                  </p>
                )}
              </div>
              <div className="rounded-2xl bg-blue-50 dark:bg-blue-900/30 p-3">
                <p className="text-xs font-bold text-blue-600">{opponentName}</p>
                <p className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
                  {t("winner.attempts", { count: gameOver.opponentAttempts.length })}
                </p>
                {gameOver.opponentAttempts.length > 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t("winner.closest")}{" "}
                    {Math.min(
                      ...gameOver.opponentAttempts.map((a) => Math.abs(a.deltaPct)),
                    ).toFixed(1)}
                    %
                  </p>
                )}
              </div>
            </div>

            {/* Detailed tries summary */}
            <div className="mt-4 max-h-48 overflow-y-auto rounded-2xl bg-slate-50 dark:bg-slate-700 p-3">
              <p className="mb-2 text-xs font-bold tracking-widest text-slate-400 dark:text-slate-500">
                {t("winner.guessesSummary")}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-blue-600">{t("game.you")}</p>
                  {gameOver.yourAttempts.length > 0 ? (
                    gameOver.yourAttempts.map((a, i) => (
                      <div
                        key={i}
                        className={`flex items-center justify-between rounded-lg px-2 py-1 text-xs ${
                          a.isCorrect
                            ? "bg-emerald-100 text-emerald-700"
                            : a.proximity === "near"
                              ? "bg-amber-100 text-amber-700"
                              : "bg-red-100 text-red-700"
                        }`}
                      >
                        <span className="font-bold">₪{a.guessValue.toFixed(2)}</span>
                        <span className="font-semibold">
                          {a.isCorrect ? "✓" : a.direction === "up" ? "↑" : "↓"}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400 dark:text-slate-500">{t("game.noGuesses")}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-blue-600">{opponentName}</p>
                  {gameOver.opponentAttempts.length > 0 ? (
                    gameOver.opponentAttempts.map((a, i) => (
                      <div
                        key={i}
                        className={`flex items-center justify-between rounded-lg px-2 py-1 text-xs ${
                          a.isCorrect
                            ? "bg-emerald-100 text-emerald-700"
                            : a.proximity === "near"
                              ? "bg-amber-100 text-amber-700"
                              : "bg-red-100 text-red-700"
                        }`}
                      >
                        <span className="font-bold">₪{a.guessValue.toFixed(2)}</span>
                        <span className="font-semibold">
                          {a.isCorrect ? "✓" : a.direction === "up" ? "↑" : "↓"}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400 dark:text-slate-500">{t("game.noGuesses")}</p>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {/* Share button */}
        <div className="mt-4 flex justify-center">
          <ShareButton
            text={generate1v1ShareText(
              iWon,
              gameOver.yourAttempts.length,
              gameOver.ratingChange,
              gameOver.newRating
            )}
          />
        </div>

        {/* Action Buttons: Rematch / Play Again + Back */}
        <div className="mt-4 flex flex-col gap-3">
          {/* Bot match: show Play Again (new room) instead of broken rematch */}
          {isBotMatch && (
            <animated.div style={buttonTrail[0]}>
              <a
                href="/1v1"
                className="inline-block w-full rounded-2xl bg-gradient-to-r from-emerald-600 to-emerald-500 px-4 py-3 text-center text-sm font-bold text-white shadow-md transition-all hover:from-emerald-700 hover:to-emerald-600 hover:shadow-lg active:scale-95"
              >
                🔄 {t("winner.playAgainBot")}
              </a>
            </animated.div>
          )}

          {/* Human rematch button */}
          {!isBotMatch && onRematchRequest && rematchState === "none" && (
            <animated.div style={buttonTrail[0]}>
              <button
                type="button"
                onClick={onRematchRequest}
                className="w-full rounded-2xl bg-gradient-to-r from-emerald-600 to-emerald-500 px-4 py-3 text-sm font-bold text-white shadow-md transition-all hover:from-emerald-700 hover:to-emerald-600 hover:shadow-lg active:scale-95"
              >
                🔄 {t("winner.rematch")}
              </button>
            </animated.div>
          )}

          {!isBotMatch && rematchState === "requested" && (
            <div className="w-full rounded-2xl bg-emerald-50 border-2 border-emerald-200 px-4 py-3 text-sm font-medium text-emerald-700 flex items-center justify-center gap-2">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-300 border-t-emerald-600" />
              {t("winner.waitingForRematch")}
            </div>
          )}

          {!isBotMatch && rematchState === "opponent_requested" && onRematchRequest && (
            <button
              type="button"
              onClick={onRematchRequest}
              className="w-full rounded-2xl bg-gradient-to-r from-emerald-600 to-emerald-500 px-4 py-3 text-sm font-bold text-white shadow-md transition-all hover:from-emerald-700 hover:to-emerald-600 hover:shadow-lg active:scale-95 animate-pulse"
            >
              🔄 {t("winner.opponentWantsRematch")}
            </button>
          )}

          {/* Back to mode selection */}
          <animated.div style={buttonTrail[buttonCount - 1]}>
            <a
              href="/1v1"
              className="inline-block w-full rounded-2xl border-2 border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-800 px-4 py-3 text-center text-sm font-bold text-blue-600 dark:text-blue-400 shadow-md transition-all hover:bg-blue-50 dark:hover:bg-blue-900/30 hover:border-blue-300 hover:shadow-lg active:scale-95"
            >
              ↩ {t("winner.backToModes")}
            </a>
          </animated.div>
        </div>
      </animated.div>
    </div>
  );
}
