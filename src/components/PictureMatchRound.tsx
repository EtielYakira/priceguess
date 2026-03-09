import { useState, useEffect } from "react";
import { animated, useTrail, useSpring } from "@react-spring/web";
import { useSpringIn, usePopIn, SPRING_CONFIGS } from "../hooks/useAnimations";

type PictureMatchOption = {
  itemName: string;
  imageUrl: string | null;
};

type PictureMatchResult = {
  correctIndex: number;
  playerAnswers: Record<string, number>;
  playerCorrect: Record<string, boolean>;
};

export default function PictureMatchRound({
  roundNumber,
  totalRounds,
  price,
  options,
  scores,
  myPlayerId,
  result,
  onAnswer,
  disabled,
}: {
  roundNumber: number;
  totalRounds: number;
  price: number;
  options: PictureMatchOption[];
  scores: Record<string, number>;
  myPlayerId: string;
  result: PictureMatchResult | null;
  onAnswer: (index: number) => void;
  disabled: boolean;
}) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  // Reset selection when round changes
  useEffect(() => {
    setSelectedIndex(null);
  }, [roundNumber]);

  const hasAnswered = selectedIndex !== null;

  const handleSelect = (index: number) => {
    if (hasAnswered || disabled) return;
    setSelectedIndex(index);
    onAnswer(index);
  };

  // ── Spring animations (all hoisted) ──
  const headerSpring = useSpringIn(0);
  const waitingPopIn = usePopIn(0);

  // Staggered card entrance
  const cardTrail = useTrail(options.length, {
    from: { opacity: 0, transform: "scale(0.85) translateY(15px)" },
    to: { opacity: 1, transform: "scale(1) translateY(0px)" },
    config: SPRING_CONFIGS.bouncy,
    delay: 100,
  });

  // Result badge pop-in
  const badgeSpring = usePopIn(100);

  return (
    <animated.div
      style={headerSpring}
      className="mx-auto w-full max-w-lg flex flex-col gap-5"
    >
      {/* Round info + price */}
      <div className="flex flex-col items-center gap-3">
        <span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-700">
          סיבוב {roundNumber}/{totalRounds}
        </span>
        <div className="w-full rounded-2xl bg-white/95 dark:bg-slate-800/95 p-4 text-center shadow-lg backdrop-blur-md">
          <p className="text-sm text-slate-500 dark:text-slate-400">איזה מוצר עולה:</p>
          <p className="mt-1 text-4xl font-black text-slate-900 dark:text-slate-100">
            ₪{price.toFixed(2)}
          </p>
          <p className="mt-1 text-sm font-medium text-slate-400 dark:text-slate-500">בחר את התמונה הנכונה!</p>
        </div>
      </div>

      {/* 2×2 Grid */}
      <div className="grid grid-cols-2 gap-3">
        {options.map((option, index) => {
          let borderClass = "border-slate-200 dark:border-slate-700 hover:border-blue-400 hover:shadow-lg";
          let overlayContent: React.ReactNode = null;

          if (result) {
            const isCorrect = index === result.correctIndex;
            const myAnswer = result.playerAnswers[myPlayerId];
            const wasMyChoice = myAnswer === index;

            if (isCorrect) {
              borderClass = "border-emerald-400 bg-emerald-50 shadow-emerald-200 shadow-md";
              overlayContent = (
                <animated.div style={badgeSpring} className="absolute inset-0 flex items-center justify-center rounded-2xl bg-emerald-500/20">
                  <span className="rounded-full bg-emerald-500 px-2 py-1 text-xs font-bold text-white">✓ נכון</span>
                </animated.div>
              );
            } else if (wasMyChoice) {
              borderClass = "border-red-400 bg-red-50 shadow-red-200 shadow-md";
              overlayContent = (
                <animated.div style={badgeSpring} className="absolute inset-0 flex items-center justify-center rounded-2xl bg-red-500/20">
                  <span className="rounded-full bg-red-500 px-2 py-1 text-xs font-bold text-white">✗</span>
                </animated.div>
              );
            } else {
              borderClass = "border-slate-200 dark:border-slate-700 opacity-50";
            }
          } else if (selectedIndex === index) {
            borderClass = "border-blue-500 bg-blue-50 shadow-blue-200 shadow-md ring-2 ring-blue-300";
          }

          return (
            <animated.button
              key={index}
              type="button"
              style={cardTrail[index]}
              onClick={() => handleSelect(index)}
              disabled={hasAnswered || disabled}
              className={`relative flex flex-col items-center gap-2 rounded-2xl border-2 bg-white/95 dark:bg-slate-800/95 p-3 shadow-md backdrop-blur-md transition-all duration-200 active:scale-[0.97] ${borderClass} ${
                !hasAnswered && !disabled ? "cursor-pointer" : "cursor-default"
              }`}
            >
              <div className="flex h-24 w-full items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-slate-50 to-slate-100 shadow-inner">
                {option.imageUrl ? (
                  <img
                    src={option.imageUrl}
                    alt={option.itemName}
                    className="h-full w-full rounded-xl object-cover"
                    loading="lazy"
                  />
                ) : (
                  <svg className="h-10 w-10 text-slate-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z" />
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <path d="M16 10a4 4 0 01-8 0" />
                  </svg>
                )}
              </div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 line-clamp-2 text-center">
                {option.itemName}
              </p>
              {overlayContent}
            </animated.button>
          );
        })}
      </div>

      {/* Waiting indicator */}
      {hasAnswered && !result && (
        <animated.div
          style={waitingPopIn}
          className="flex items-center justify-center gap-2 rounded-2xl bg-white/90 dark:bg-slate-800/90 px-4 py-3 text-sm font-medium text-slate-600 dark:text-slate-400 shadow-md backdrop-blur-md"
        >
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-200 border-t-red-500" />
          ממתין ליריב...
        </animated.div>
      )}
    </animated.div>
  );
}
