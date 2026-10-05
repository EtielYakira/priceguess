import { useState } from "react";
import { animated } from "@react-spring/web";
import { useSpringIn, useScaleBounce, usePopIn } from "../hooks/useAnimations";
import { t } from "../i18n/t";

type Props = {
  roundData: {
    roundNumber: number;
    totalRounds: number;
    knownItem: { itemName: string; imageUrl: string | null; price: number };
    unknownItem: { itemName: string; imageUrl: string | null };
    scores: Record<string, number>;
  };
  result: {
    correctAnswer: "higher" | "lower";
    unknownPrice: number;
    playerAnswers: Record<string, "higher" | "lower">;
    playerCorrect: Record<string, boolean>;
    scores: Record<string, number>;
  } | null;
  myPlayerId: string;
  onAnswer: (answer: "higher" | "lower") => void;
  disabled: boolean;
};

export default function HigherLowerRound({ roundData, result, myPlayerId, onAnswer, disabled }: Props) {
  const [selectedAnswer, setSelectedAnswer] = useState<"higher" | "lower" | null>(null);
  const [isImageBroken, setIsImageBroken] = useState<Record<string, boolean>>({});

  const leftSpring = useSpringIn(0);
  const rightSpring = useSpringIn(150);
  const [higherBtnStyle, higherBounce] = useScaleBounce();
  const [lowerBtnStyle, lowerBounce] = useScaleBounce();
  const resultBadgeSpring = usePopIn(200);

  const handleAnswer = (answer: "higher" | "lower") => {
    if (selectedAnswer || disabled) return;
    setSelectedAnswer(answer);
    if (answer === "higher") higherBounce();
    else lowerBounce();
    onAnswer(answer);
  };

  const myCorrect = result?.playerCorrect[myPlayerId];

  return (
    <div className="flex flex-col gap-4">
      {/* Round info */}
      <div className="flex items-center justify-between rounded-xl bg-white/90 dark:bg-slate-800/90 px-4 py-2 shadow-md backdrop-blur">
        <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
          {t("multiplayer.round", { current: roundData.roundNumber, total: roundData.totalRounds })}
        </span>
        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
          {t("higherLower.title")}
        </span>
      </div>

      {/* Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {/* Known */}
        <animated.div style={leftSpring} className="flex flex-col items-center rounded-2xl bg-white/90 dark:bg-slate-800/90 p-4 shadow-lg backdrop-blur-md">
          <div className="flex h-24 w-24 sm:h-32 sm:w-32 items-center justify-center overflow-hidden rounded-xl bg-slate-50 dark:bg-slate-700 shadow-inner ring-1 ring-slate-200 dark:ring-slate-600">
            {roundData.knownItem.imageUrl && !isImageBroken["known"] ? (
              <img src={roundData.knownItem.imageUrl} alt={roundData.knownItem.itemName} className="h-full w-full rounded-xl object-cover" onError={() => setIsImageBroken((p) => ({ ...p, known: true }))} />
            ) : <span className="text-2xl">🛒</span>}
          </div>
          <h3 className="mt-2 text-center text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-2">{roundData.knownItem.itemName}</h3>
          <p className="mt-1 text-xl sm:text-2xl font-black text-blue-600 dark:text-blue-400">₪{roundData.knownItem.price.toFixed(2)}</p>
        </animated.div>

        {/* Unknown */}
        <animated.div
          style={rightSpring}
          className={`relative flex flex-col items-center rounded-2xl p-4 shadow-lg backdrop-blur-md transition-colors duration-300 ${
            result
              ? myCorrect ? "bg-emerald-50/90 dark:bg-emerald-900/40 ring-2 ring-emerald-400" : "bg-red-50/90 dark:bg-red-900/40 ring-2 ring-red-400"
              : "bg-white/90 dark:bg-slate-800/90"
          }`}
        >
          <div className="flex h-24 w-24 sm:h-32 sm:w-32 items-center justify-center overflow-hidden rounded-xl bg-slate-50 dark:bg-slate-700 shadow-inner ring-1 ring-slate-200 dark:ring-slate-600">
            {roundData.unknownItem.imageUrl && !isImageBroken["unknown"] ? (
              <img src={roundData.unknownItem.imageUrl} alt={roundData.unknownItem.itemName} className="h-full w-full rounded-xl object-cover" onError={() => setIsImageBroken((p) => ({ ...p, unknown: true }))} />
            ) : <span className="text-2xl">🛒</span>}
          </div>
          <h3 className="mt-2 text-center text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-2">{roundData.unknownItem.itemName}</h3>
          {result ? (
            <p className={`mt-1 text-xl sm:text-2xl font-black ${myCorrect ? "text-emerald-600" : "text-red-600"}`}>₪{result.unknownPrice.toFixed(2)}</p>
          ) : (
            <p className="mt-1 text-xl sm:text-2xl font-black text-slate-300 dark:text-slate-600">₪?.??</p>
          )}
          {result && (
            <animated.div style={resultBadgeSpring} className={`absolute -top-2 -end-2 flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-white shadow-md ${myCorrect ? "bg-emerald-500" : "bg-red-500"}`}>
              {myCorrect ? "✓" : "✗"}
            </animated.div>
          )}
        </animated.div>
      </div>

      {/* Buttons */}
      {!result && (
        <div className="grid grid-cols-2 gap-3">
          <animated.button
            style={higherBtnStyle}
            onClick={() => handleAnswer("higher")}
            disabled={!!selectedAnswer || disabled}
            className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-lg transition-all hover:shadow-xl active:scale-95 disabled:opacity-50"
          >
            ↑ {t("higherLower.higher")}
          </animated.button>
          <animated.button
            style={lowerBtnStyle}
            onClick={() => handleAnswer("lower")}
            disabled={!!selectedAnswer || disabled}
            className="flex items-center justify-center gap-2 rounded-2xl bg-red-600 px-4 py-3 text-sm font-bold text-white shadow-lg transition-all hover:shadow-xl active:scale-95 disabled:opacity-50"
          >
            ↓ {t("higherLower.lower")}
          </animated.button>
        </div>
      )}

      {/* Waiting for opponent */}
      {selectedAnswer && !result && (
        <p className="text-center text-xs text-slate-400 dark:text-slate-500 animate-pulse">{t("game.maxAttemptsReached")}</p>
      )}
    </div>
  );
}
