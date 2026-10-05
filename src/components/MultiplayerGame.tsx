import type { FormEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { animated, useSpring, useTransition } from "@react-spring/web";
import confetti from "canvas-confetti";
import { useWebHaptics } from "web-haptics/react";
import { GameWebSocket } from "../lib/ws-client";
import { getOrCreatePlayerId, getDisplayName, isAuthenticated as checkAuth } from "../lib/player-id";
import WaitingRoom from "./WaitingRoom";
import OpponentPanel from "./OpponentPanel";
import WinnerOverlay from "./WinnerOverlay";
import PictureMatchRound from "./PictureMatchRound";
import HigherLowerRound from "./HigherLowerRound";
import DragSortRound from "./DragSortRound";
import CartBuilderRound from "./CartBuilderRound";
import {
  useSpringIn,
  useScaleBounce,
  usePopIn,
  useNumberSpring,
  SPRING_CONFIGS,
} from "../hooks/useAnimations";
import { t } from "../i18n/t";

type Proximity = "near" | "far";
type Direction = "up" | "down";
type GameVariant = "classic" | "best_of_3" | "best_of_5" | "picture_match" | "higher_lower" | "drag_sort" | "cart_builder";

type GuessResult = {
  guessValue: number;
  deltaPct: number;
  direction: Direction;
  proximity: Proximity;
  isCorrect: boolean;
  attemptIndex: number;
};

type ChallengeDisplay = {
  itemName: string;
  description: string | null;
  imageUrl: string | null;
  unit: string | null;
};

type OpponentInfo = {
  playerId: string;
  displayName: string;
  isBot: boolean;
  attemptCount: number;
  proximities: Proximity[];
};

type PictureMatchOption = {
  itemName: string;
  imageUrl: string | null;
};

type PictureMatchRoundData = {
  roundNumber: number;
  totalRounds: number;
  price: number;
  options: PictureMatchOption[];
  scores: Record<string, number>;
};

type PictureMatchResultData = {
  correctIndex: number;
  playerAnswers: Record<string, number>;
  playerCorrect: Record<string, boolean>;
  scores: Record<string, number>;
};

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

type Phase = "connecting" | "waiting" | "countdown" | "playing" | "finished";

const MAX_ATTEMPTS = 6;

export default function MultiplayerGame({
  roomId,
  wsUrl,
}: {
  roomId: string;
  wsUrl: string;
}) {
  const [phase, setPhase] = useState<Phase>("connecting");
  const [challenge, setChallenge] = useState<ChallengeDisplay | null>(null);
  const [myAttempts, setMyAttempts] = useState<GuessResult[]>([]);
  const [opponent, setOpponent] = useState<OpponentInfo | null>(null);
  const [countdown, setCountdown] = useState(3);
  const [gameOver, setGameOver] = useState<GameOverData | null>(null);
  const [guessInput, setGuessInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isImageBroken, setIsImageBroken] = useState(false);
  const [roomType, setRoomType] = useState<"friend" | "random" | "ranked">("friend");
  const [myPlayerId, setMyPlayerId] = useState("");
  const [gameVariant, setGameVariant] = useState<GameVariant>("classic");
  const [currentRound, setCurrentRound] = useState(1);
  const [totalRounds, setTotalRounds] = useState(1);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [roundResultText, setRoundResultText] = useState<string | null>(null);

  // Picture match state
  const [pictureMatchRound, setPictureMatchRound] = useState<PictureMatchRoundData | null>(null);
  const [pictureMatchResult, setPictureMatchResult] = useState<PictureMatchResultData | null>(null);

  // Higher/Lower state
  const [hlRound, setHlRound] = useState<any>(null);
  const [hlResult, setHlResult] = useState<any>(null);

  // Drag sort state
  const [dsRound, setDsRound] = useState<any>(null);
  const [dsResult, setDsResult] = useState<any>(null);

  // Cart builder state
  const [cbRound, setCbRound] = useState<any>(null);
  const [cbResult, setCbResult] = useState<any>(null);

  // Rematch state
  const [rematchState, setRematchState] = useState<"none" | "requested" | "opponent_requested">("none");

  const wsRef = useRef<GameWebSocket | null>(null);
  const { trigger: haptic } = useWebHaptics({ showSwitch: false });

  // ── Spring animations (all hoisted to top level) ──
  const [btnStyle, btnBounce] = useScaleBounce();
  const countdownSpring = useNumberSpring(countdown);
  const roundResultSpring = usePopIn(0);
  const countdownCardSpring = useSpringIn(0);
  const productCardSpring = useSpringIn(0);
  const guessAreaSpring = useSpringIn(100);
  const maxAttemptsSpring = usePopIn(0);
  const waitingSpring = usePopIn(0);

  // Guess row transitions
  const guessTransitions = useTransition(myAttempts, {
    keys: (_item: GuessResult, index: number) => index,
    from: { opacity: 0, transform: "translateX(-20px) scale(0.95)" },
    enter: { opacity: 1, transform: "translateX(0px) scale(1)" },
    config: SPRING_CONFIGS.bouncy,
    trail: 50,
  });

  const handleGuessResult = useCallback((data: GuessResult) => {
    setMyAttempts((prev) => [...prev, data]);
    setGuessInput("");
    setError(null);
    if (data.isCorrect) haptic("success");
    else if (data.proximity === "near") haptic("light");
    else haptic("warning");
  }, []);

  const handleOpponentGuess = useCallback(
    (data: { attemptIndex: number; proximity: Proximity }) => {
      setOpponent((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          attemptCount: data.attemptIndex,
          proximities: [...prev.proximities, data.proximity],
        };
      });
    },
    [],
  );

  const handleGameOver = useCallback(
    (data: GameOverData) => {
      setGameOver(data);
      setPhase("finished");
      if (data.finalScores) setScores(data.finalScores);
      if (data.gameVariant) setGameVariant(data.gameVariant);
      if (data.winner && data.winner === myPlayerId) {
        haptic("heavy");
        triggerConfetti();
      } else if (data.winner && data.winner !== myPlayerId) {
        haptic("error");
      }
    },
    [myPlayerId],
  );

  useEffect(() => {
    const playerId = getOrCreatePlayerId();
    const displayName = getDisplayName();
    setMyPlayerId(playerId);

    const ws = new GameWebSocket();
    wsRef.current = ws;

    const baseWsUrl = wsUrl || `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}`;
    ws.connect(`${baseWsUrl}/ws/${roomId}`);

    ws.on("_open", () => {
      ws.send({ type: "join", playerId, displayName, isAuthenticated: checkAuth() });
    });

    ws.on("room_state", (data: any) => {
      setChallenge(data.challenge);
      setPhase(data.phase);
      setRoomType(data.roomType);
      setGameVariant(data.gameVariant || "classic");
      setMyAttempts(data.you.attempts || []);
      if (data.currentRound) setCurrentRound(data.currentRound);
      if (data.totalRounds) setTotalRounds(data.totalRounds);
      if (data.scores) setScores(data.scores);
      if (data.opponent) {
        setOpponent(data.opponent);
      }
      if (data.phase === "finished" && data.winner) {
        setGameOver({
          winner: data.winner,
          winReason: data.winReason,
          targetPrice: data.targetPrice,
          yourAttempts: data.you.attempts || [],
          opponentAttempts: [],
          finalScores: data.scores,
          gameVariant: data.gameVariant,
        });
      }
    });

    ws.on("opponent_joined", (data: any) => {
      setOpponent({
        playerId: data.playerId,
        displayName: data.displayName,
        isBot: data.isBot,
        attemptCount: 0,
        proximities: [],
      });
    });

    ws.on("countdown", (data: any) => {
      setPhase("countdown");
      setCountdown(data.secondsLeft);
    });

    ws.on("game_start", (data: any) => {
      setPhase("playing");
      if (data.gameVariant) setGameVariant(data.gameVariant);
      if (data.currentRound) setCurrentRound(data.currentRound);
      if (data.totalRounds) setTotalRounds(data.totalRounds);
      if (data.scores) setScores(data.scores);
      // Reset for new round
      setMyAttempts([]);
      setGuessInput("");
      setIsImageBroken(false);
      setOpponent((prev) => prev ? { ...prev, attemptCount: 0, proximities: [] } : prev);
      setPictureMatchRound(null);
      setPictureMatchResult(null);
      setHlRound(null);
      setHlResult(null);
      setDsRound(null);
      setDsResult(null);
      setCbRound(null);
      setCbResult(null);
      setRoundResultText(null);
    });

    ws.on("guess_result", handleGuessResult);
    ws.on("opponent_guess", handleOpponentGuess);
    ws.on("game_over", handleGameOver);

    // Picture match messages
    ws.on("picture_match_round", (data: any) => {
      setPictureMatchRound(data);
      setPictureMatchResult(null);
      setScores(data.scores);
    });

    ws.on("picture_match_result", (data: any) => {
      setPictureMatchResult(data);
      setScores(data.scores);
      if (data.playerCorrect[playerId]) haptic("success");
      else haptic("warning");
    });

    // Higher/Lower messages
    ws.on("higher_lower_round", (data: any) => {
      setHlRound(data);
      setHlResult(null);
      setScores(data.scores);
    });
    ws.on("higher_lower_result", (data: any) => {
      setHlResult(data);
      setScores(data.scores);
      if (data.playerCorrect[playerId]) haptic("success");
      else haptic("warning");
    });

    // Drag sort messages
    ws.on("drag_sort_round", (data: any) => {
      setDsRound(data);
      setDsResult(null);
      setScores(data.scores);
    });
    ws.on("drag_sort_result", (data: any) => {
      setDsResult(data);
      setScores(data.scores);
    });

    // Cart builder messages
    ws.on("cart_builder_round", (data: any) => {
      setCbRound(data);
      setCbResult(null);
      setScores(data.scores);
    });
    ws.on("cart_builder_result", (data: any) => {
      setCbResult(data);
      setScores(data.scores);
    });

    // Multi-round result
    ws.on("round_result", (data: any) => {
      setScores(data.scores);
      setCurrentRound(data.roundNumber);
      if (!data.isMatchOver) {
        const roundWinner = data.roundWinner;
        const text = roundWinner === playerId
          ? t("multiplayer.roundWon", { round: data.roundNumber })
          : t("multiplayer.roundLost", { round: data.roundNumber });
        setRoundResultText(text);
        if (roundWinner === playerId) haptic("success");
        else haptic("warning");
        setTimeout(() => setRoundResultText(null), 2000);
      }
    });

    // Rematch messages
    ws.on("rematch_requested", (_data: any) => {
      setRematchState("opponent_requested");
    });

    ws.on("rematch_accepted", (data: any) => {
      window.location.href = `/1v1/${data.newRoomId}`;
    });

    ws.on("opponent_disconnected", () => {
      setOpponent((prev) => (prev ? { ...prev, connected: false } as any : prev));
    });

    ws.on("error", (data: any) => {
      setError(data.message);
    });

    ws.on("_close", () => {
      if (phase !== "finished") {
        setError(t("game.disconnected"));
      }
    });

    const clientTimeout = setTimeout(() => {
      setGameOver((prev) => {
        if (prev) return prev;
        return {
          winner: null,
          winReason: "timeout",
          targetPrice: 0,
          yourAttempts: [],
          opponentAttempts: [],
        };
      });
      setPhase("finished");
    }, 50_000);

    const clearGameStartTimeout = ws.on("game_start", () => {
      clearTimeout(clientTimeout);
    });
    const clearGameOverTimeout = ws.on("game_over", () => {
      clearTimeout(clientTimeout);
    });

    return () => {
      clearTimeout(clientTimeout);
      clearGameStartTimeout();
      clearGameOverTimeout();
      ws.close();
    };
  }, [roomId, wsUrl]);

  useEffect(() => {
    if (!wsRef.current) return;
    return wsRef.current.on("game_over", handleGameOver);
  }, [handleGameOver]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (phase !== "playing") return;

    const guessValue = Number(guessInput);
    if (!Number.isFinite(guessValue) || guessValue <= 0) {
      setError(t("game.invalidNumber"));
      return;
    }

    btnBounce();

    wsRef.current?.send({
      type: "guess",
      guessValue: Math.round(guessValue * 100) / 100,
    });
  };

  const handlePictureMatchAnswer = (index: number) => {
    wsRef.current?.send({
      type: "picture_match_answer",
      chosenIndex: index,
    });
  };

  const handleHigherLowerAnswer = (answer: "higher" | "lower") => {
    wsRef.current?.send({ type: "higher_lower_answer", answer });
  };

  const handleDragSortAnswer = (placements: Record<number, "below" | "above">) => {
    wsRef.current?.send({ type: "drag_sort_answer", placements });
  };

  const handleCartBuilderAnswer = (selectedIds: number[]) => {
    wsRef.current?.send({ type: "cart_builder_answer", selectedIds });
  };

  const handleRematchRequest = () => {
    wsRef.current?.send({ type: "rematch_request" });
    setRematchState("requested");
  };

  const isPlaying = phase === "playing";
  const canGuess = isPlaying && myAttempts.length < MAX_ATTEMPTS;
  const isMultiRound = gameVariant === "best_of_3" || gameVariant === "best_of_5";
  const isPictureMatch = gameVariant === "picture_match";
  const isHigherLower = gameVariant === "higher_lower";
  const isDragSort = gameVariant === "drag_sort";
  const isCartBuilder = gameVariant === "cart_builder";
  const isSpecialMode = isPictureMatch || isHigherLower || isDragSort || isCartBuilder;

  const variantLabel = {
    classic: "",
    best_of_3: t("multiplayer.bestOf3"),
    best_of_5: t("multiplayer.bestOf5"),
    picture_match: t("multiplayer.pictureMatch"),
    higher_lower: t("higherLower.title"),
    drag_sort: t("dragSort.title"),
    cart_builder: t("cartBuilder.title"),
  }[gameVariant];

  // ── Waiting Phase ──
  if (phase === "connecting" || phase === "waiting") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col items-center justify-center gap-6 px-4 py-8">
        <WaitingRoom
          roomId={roomId}
          roomType={roomType}
          isConnecting={phase === "connecting"}
        />
      </main>
    );
  }

  // ── Countdown Phase ──
  if (phase === "countdown") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col items-center justify-center gap-6 px-4 py-8">
        <animated.div
          style={countdownCardSpring}
          className="rounded-3xl bg-white/90 dark:bg-slate-800/90 p-12 text-center shadow-2xl backdrop-blur-md"
        >
          {variantLabel && (
            <span className="inline-block rounded-full bg-neon px-3 py-1 text-xs font-bold text-neon-ink mb-3">
              {variantLabel}
            </span>
          )}
          <p className="text-sm font-medium text-slate-400 dark:text-slate-500">{t("multiplayer.gameStartsIn")}</p>
          <animated.p
            style={countdownSpring}
            className="mt-4 text-8xl font-black bg-blue-600 bg-clip-text text-transparent"
          >
            {countdown}
          </animated.p>
          {opponent && (
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
              {t("multiplayer.vs")} <span className="font-bold text-slate-700 dark:text-slate-200">{opponent.displayName}</span>
              {opponent.isBot && ` (${t("game.bot")})`}
            </p>
          )}
        </animated.div>
      </main>
    );
  }

  // ── Playing & Finished Phases ──
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-2">
        <a
          href="/1v1"
          className="inline-flex items-center gap-2 rounded-xl bg-white/90 dark:bg-slate-800/90 px-4 py-2 text-sm font-semibold text-blue-600 dark:text-blue-400 shadow-md backdrop-blur transition-all duration-300 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:scale-105"
        >
          &larr; {t("multiplayer.back")}
        </a>

        {/* Round & Score indicator for multi-round */}
        {(isMultiRound || isSpecialMode) && (
          <div className="flex items-center gap-3 rounded-xl bg-white/90 dark:bg-slate-800/90 px-4 py-2 shadow-md backdrop-blur">
            {variantLabel && (
              <span className="text-xs font-bold text-neon">{variantLabel}</span>
            )}
            <span className="text-xs text-slate-400 dark:text-slate-500">|</span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t("multiplayer.round", { current: currentRound, total: totalRounds })}
            </span>
            {Object.keys(scores).length === 2 && (
              <>
                <span className="text-xs text-slate-400 dark:text-slate-500">|</span>
                <div className="flex items-center gap-1 text-xs font-bold">
                  <span className="text-blue-600">{scores[myPlayerId] ?? 0}</span>
                  <span className="text-slate-300">-</span>
                  <span className="text-blue-600">
                    {Object.entries(scores).find(([id]) => id !== myPlayerId)?.[1] ?? 0}
                  </span>
                </div>
              </>
            )}
          </div>
        )}

        {opponent && (
          <div className="rounded-xl bg-white/90 dark:bg-slate-800/90 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 shadow-md backdrop-blur">
            {t("multiplayer.vs")}: <span className="font-bold text-slate-900 dark:text-slate-100">{opponent.displayName}</span>
            {opponent.isBot && ` (${t("game.bot")})`}
          </div>
        )}
      </header>

      {/* Round result overlay */}
      {roundResultText && (
        <animated.div
          style={roundResultSpring}
          className="rounded-2xl bg-white/95 dark:bg-slate-800/95 p-4 text-center shadow-lg backdrop-blur-md"
        >
          <p className="text-lg font-bold text-slate-800 dark:text-slate-200">{roundResultText}</p>
        </animated.div>
      )}

      {/* Higher/Lower Mode */}
      {isHigherLower && hlRound ? (
        <HigherLowerRound
          key={hlRound.roundNumber}
          roundData={hlRound}
          result={hlResult}
          myPlayerId={myPlayerId}
          onAnswer={handleHigherLowerAnswer}
          disabled={phase !== "playing"}
        />
      ) : isDragSort && dsRound ? (
        <DragSortRound
          roundData={dsRound}
          result={dsResult}
          myPlayerId={myPlayerId}
          onAnswer={handleDragSortAnswer}
          disabled={phase !== "playing"}
        />
      ) : isCartBuilder && cbRound ? (
        <CartBuilderRound
          roundData={cbRound}
          result={cbResult}
          myPlayerId={myPlayerId}
          onAnswer={handleCartBuilderAnswer}
          disabled={phase !== "playing"}
        />
      ) : isPictureMatch && pictureMatchRound ? (
        <PictureMatchRound
          key={pictureMatchRound.roundNumber}
          roundNumber={pictureMatchRound.roundNumber}
          totalRounds={pictureMatchRound.totalRounds}
          price={pictureMatchRound.price}
          options={pictureMatchRound.options}
          scores={scores}
          myPlayerId={myPlayerId}
          result={pictureMatchResult}
          onAnswer={handlePictureMatchAnswer}
          disabled={phase !== "playing"}
        />
      ) : !isSpecialMode ? (
        /* Classic / Best of N Mode */
        <div className="grid gap-6 md:grid-cols-2">
          {/* Your Game */}
          <section className="flex flex-col gap-4">
            {/* Product Card */}
            {challenge && (
              <animated.div
                style={productCardSpring}
                className="overflow-hidden rounded-3xl bg-white/90 dark:bg-slate-800/90 p-5 text-center shadow-xl backdrop-blur-md"
              >
                <div className="flex flex-col items-center gap-3">
                  <div className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-2xl bg-blue-50 dark:bg-slate-700 shadow-inner ring-2 ring-blue-100 dark:ring-blue-800">
                    {challenge.imageUrl && !isImageBroken ? (
                      <img
                        src={challenge.imageUrl}
                        alt={challenge.itemName}
                        className="h-full w-full rounded-2xl object-cover"
                        loading="lazy"
                        onError={() => setIsImageBroken(true)}
                      />
                    ) : (
                      <svg className="h-12 w-12 text-blue-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z" />
                        <line x1="3" y1="6" x2="21" y2="6" />
                        <path d="M16 10a4 4 0 01-8 0" />
                      </svg>
                    )}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">{challenge.itemName}</h2>
                  {challenge.description && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{challenge.description}</p>
                  )}
                  {challenge.unit && (
                    <span className="inline-block rounded-full bg-blue-100 dark:bg-blue-900/40 px-3 py-1 text-xs font-semibold text-blue-700 dark:text-blue-400">
                      {challenge.unit}
                    </span>
                  )}
                </div>
              </animated.div>
            )}

            {/* Your Guesses */}
            <animated.div
              style={guessAreaSpring}
              className="rounded-3xl bg-white/90 dark:bg-slate-800/90 p-5 shadow-xl backdrop-blur-md"
            >
              <div className="flex flex-col items-center gap-2">
                <span className="text-xs font-bold text-blue-600">{t("game.you")}</span>
                <div className="flex items-center gap-2" dir="ltr">
                  {Array.from({ length: MAX_ATTEMPTS }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-3 w-3 rounded-full transition-all duration-500 ${
                        i < myAttempts.length
                          ? myAttempts[i].isCorrect
                            ? "bg-emerald-500 scale-125 shadow-md shadow-emerald-200"
                            : myAttempts[i].proximity === "near"
                              ? "bg-amber-400 scale-110 shadow-md shadow-amber-200"
                              : "bg-red-400 scale-110 shadow-md shadow-red-200"
                          : "bg-slate-200 dark:bg-slate-600"
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-4 space-y-2">
                {guessTransitions((style, attempt) => (
                  <animated.div style={style}>
                    <GuessRow attempt={attempt} />
                  </animated.div>
                ))}
              </div>

              {isPlaying && myAttempts.length >= MAX_ATTEMPTS ? (
                <animated.div
                  style={maxAttemptsSpring}
                  className="mt-4 flex items-center justify-center gap-2 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3"
                >
                  <span className="text-lg">🛑</span>
                  <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                    {t("game.maxAttemptsReached")}
                  </p>
                </animated.div>
              ) : (
                <form className="mt-4 flex flex-col gap-2" onSubmit={handleSubmit}>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <span className="pointer-events-none absolute top-1/2 start-3 -translate-y-1/2 text-base font-semibold text-slate-400 dark:text-slate-500">
                        ₪
                      </span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        value={guessInput}
                        onChange={(e) => setGuessInput(e.target.value)}
                        className="w-full rounded-2xl border-2 border-blue-200 dark:border-blue-700 bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 py-2.5 ps-9 pe-3 text-center text-base shadow-sm transition-all focus:border-neon focus:outline-none focus:ring-2 focus:ring-[color:var(--color-accent-glow)] disabled:bg-slate-50 dark:disabled:bg-slate-800"
                        placeholder="14.90"
                        disabled={!canGuess}
                      />
                    </div>
                    <animated.button
                      type="submit"
                      style={btnStyle}
                      className="h-11 rounded-2xl bg-neon text-neon-ink px-4 py-2.5 text-sm font-extrabold neon-glow transition-all hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-300 dark:disabled:bg-slate-600 disabled:shadow-none disabled:hover:scale-100 disabled:text-slate-500"
                      disabled={!canGuess}
                    >
                      {t("game.guessButton")}
                    </animated.button>
                  </div>
                  {error && <p className="text-xs font-medium text-red-500">{error}</p>}
                </form>
              )}
            </animated.div>
          </section>

          {/* Opponent Panel */}
          <OpponentPanel opponent={opponent} maxAttempts={MAX_ATTEMPTS} />
        </div>
      ) : null}

      {/* Winner Overlay */}
      {gameOver && (
        <WinnerOverlay
          gameOver={gameOver}
          myPlayerId={myPlayerId}
          opponentName={opponent?.displayName || t("game.opponent")}
          rematchState={rematchState}
          onRematchRequest={opponent?.isBot ? undefined : handleRematchRequest}
          isBotMatch={opponent?.isBot ?? false}
        />
      )}
    </main>
  );
}

function GuessRow({ attempt }: { attempt: { guessValue: number; deltaPct: number; direction: "up" | "down"; proximity: "near" | "far"; isCorrect: boolean } }) {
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
    ? "text-emerald-600 dark:text-emerald-400"
    : isClose
      ? "text-amber-600 dark:text-amber-400"
      : "text-red-600 dark:text-red-400";

  const indicatorClass = attempt.isCorrect
    ? "bg-emerald-500 text-white shadow-emerald-200"
    : isClose
      ? "bg-amber-400 text-white shadow-amber-200"
      : "bg-red-500 text-white shadow-red-200";

  const directionText = !attempt.isCorrect
    ? attempt.direction === "up"
      ? t("game.priceHigher")
      : t("game.priceLower")
    : null;

  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-2xl border-2 px-3 py-2 shadow-sm transition-all ${cardStyle}`}
    >
      <div className="text-start">
        <p className="text-base font-bold text-slate-900 dark:text-slate-100">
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
        className={`${indicatorClass} flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold shadow-md`}
      >
        {attempt.isCorrect ? "✓" : attempt.direction === "up" ? "↑" : "↓"}
      </span>
    </div>
  );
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
