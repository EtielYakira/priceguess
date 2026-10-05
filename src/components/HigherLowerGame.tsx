import { useCallback, useEffect, useState } from "react";
import { animated } from "@react-spring/web";
import confetti from "canvas-confetti";
import { useWebHaptics } from "web-haptics/react";
import { useSpringIn, useScaleBounce, usePopIn } from "../hooks/useAnimations";
import ShareButton from "./ShareButton";
import { t } from "../i18n/t";

type Item = {
  id: number;
  itemName: string;
  description: string | null;
  imageUrl: string | null;
  unit: string | null;
  targetPrice: number;
};

type Props = {
  initialItems: Item[];
};

type Phase = "playing" | "revealing" | "gameover";

export default function HigherLowerGame({ initialItems }: Props) {
  const [items, setItems] = useState<Item[]>(initialItems);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [streak, setStreak] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [phase, setPhase] = useState<Phase>("playing");
  const [lastAnswer, setLastAnswer] = useState<"correct" | "wrong" | null>(null);
  const [revealedPrice, setRevealedPrice] = useState<number | null>(null);
  const [isImageBroken, setIsImageBroken] = useState<Record<number, boolean>>({});

  const { trigger: haptic } = useWebHaptics({ showSwitch: false });

  const leftSpring = useSpringIn(0);
  const rightSpring = useSpringIn(150);
  const streakSpring = usePopIn(0);
  const resultSpring = usePopIn(200);

  // Load high score
  useEffect(() => {
    try {
      const saved = localStorage.getItem("priceguess_hl_highscore");
      if (saved) setHighScore(Number(saved));
    } catch {}
  }, []);

  // Fetch more items when running low
  const fetchMoreItems = useCallback(async () => {
    try {
      const resp = await fetch("/api/random-items?count=20");
      const data = await resp.json();
      if (data.items?.length) {
        setItems((prev) => [...prev, ...data.items]);
      }
    } catch {}
  }, []);

  // Fetch completely fresh items (for play again)
  const fetchFreshItems = useCallback(async () => {
    try {
      const resp = await fetch("/api/random-items?count=20");
      const data = await resp.json();
      if (data.items?.length) {
        setItems(data.items);
        setCurrentIndex(0);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (items.length - currentIndex < 5) {
      fetchMoreItems();
    }
  }, [currentIndex, items.length, fetchMoreItems]);

  const leftItem = items[currentIndex];
  const rightItem = items[currentIndex + 1];

  if (!leftItem || !rightItem) {
    return (
      <div className="flex items-center justify-center rounded-2xl bg-white/90 dark:bg-slate-800/90 p-10 shadow-lg backdrop-blur-md">
        <p className="text-slate-500 dark:text-slate-400">{t("game.challengeNotReady")}</p>
      </div>
    );
  }

  const handleAnswer = (answer: "higher" | "lower") => {
    if (phase !== "playing") return;

    const isHigher = rightItem.targetPrice >= leftItem.targetPrice;
    const correct = (answer === "higher" && isHigher) || (answer === "lower" && !isHigher);

    setRevealedPrice(rightItem.targetPrice);
    setLastAnswer(correct ? "correct" : "wrong");
    setPhase("revealing");

    if (correct) {
      haptic("success");
      const newStreak = streak + 1;
      setStreak(newStreak);
      if (newStreak > highScore) {
        setHighScore(newStreak);
        try { localStorage.setItem("priceguess_hl_highscore", String(newStreak)); } catch {}
      }
      if (newStreak % 5 === 0) {
        confetti({ particleCount: 60, spread: 80, origin: { y: 0.6 }, colors: ["#2563eb", "#60a5fa", "#10b981"] });
      }
      setTimeout(() => {
        setCurrentIndex((prev) => prev + 1);
        setRevealedPrice(null);
        setLastAnswer(null);
        setPhase("playing");
        setIsImageBroken({});
      }, 1200);
    } else {
      haptic("error");
      setTimeout(() => {
        setPhase("gameover");
      }, 1500);
    }
  };

  const handlePlayAgain = () => {
    setStreak(0);
    setPhase("playing");
    setRevealedPrice(null);
    setLastAnswer(null);
    setIsImageBroken({});
    fetchFreshItems();
  };

  const shareText = `${t("higherLower.title")} 🏷️\n${t("higherLower.streak")}: ${streak} 🔥\nhttps://price.etiel.dev/higher-lower`;

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      {/* Streak Counter */}
      <animated.div
        style={streakSpring}
        className="flex items-center justify-between rounded-2xl bg-white/90 dark:bg-slate-800/90 p-3 shadow-lg backdrop-blur-md"
      >
        <div className="flex items-center gap-2">
          <span className="text-2xl">🔥</span>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {t("higherLower.streak")}
            </p>
            <p className="text-2xl font-black text-slate-900 dark:text-slate-100">{streak}</p>
          </div>
        </div>
        <div className="text-end">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {t("higherLower.highScore")}
          </p>
          <p className="text-lg font-bold text-blue-600 dark:text-blue-400">{highScore}</p>
        </div>
      </animated.div>

      {/* Game Over */}
      {phase === "gameover" && (
        <animated.div
          style={resultSpring}
          className="rounded-2xl border-2 border-red-300 dark:border-red-600 bg-red-50 dark:bg-red-900/30 p-6 text-center shadow-lg"
        >
          <div className="text-3xl mb-2">😢</div>
          <h3 className="text-xl font-bold text-red-700 dark:text-red-400">{t("higherLower.gameOver")}</h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t("higherLower.finalStreak", { streak: String(streak) })}
          </p>
          <div className="mt-4 flex flex-col items-center gap-3">
            <ShareButton text={shareText} />
            <button
              onClick={handlePlayAgain}
              className="h-11 rounded-xl bg-neon text-neon-ink px-6 py-2.5 text-sm font-extrabold neon-glow transition-all hover:brightness-110 active:scale-95"
            >
              {t("higherLower.playAgain")}
            </button>
          </div>
        </animated.div>
      )}

      {/* Cards */}
      {phase !== "gameover" && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {/* Left Card (Known Price) */}
          <animated.div
            style={leftSpring}
            className="flex flex-col items-center rounded-2xl bg-white/90 dark:bg-slate-800/90 p-4 shadow-lg backdrop-blur-md"
          >
            <div className="flex h-28 w-28 sm:h-36 sm:w-36 items-center justify-center overflow-hidden rounded-xl bg-slate-50 dark:bg-slate-700 shadow-inner ring-1 ring-slate-200 dark:ring-slate-600">
              {leftItem.imageUrl && !isImageBroken[leftItem.id] ? (
                <img
                  src={leftItem.imageUrl}
                  alt={leftItem.itemName}
                  className="h-full w-full rounded-xl object-cover"
                  loading="lazy"
                  onError={() => setIsImageBroken((prev) => ({ ...prev, [leftItem.id]: true }))}
                />
              ) : (
                <span className="text-3xl">🛒</span>
              )}
            </div>
            <h3 className="mt-2 text-center text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-2">
              {leftItem.itemName}
            </h3>
            <p className="mt-1 text-xl sm:text-2xl font-black text-blue-600 dark:text-blue-400">
              ₪{leftItem.targetPrice.toFixed(2)}
            </p>
          </animated.div>

          {/* Right Card (Unknown Price) */}
          <animated.div
            style={rightSpring}
            className={`relative flex flex-col items-center rounded-2xl p-4 shadow-lg backdrop-blur-md transition-colors duration-300 ${
              lastAnswer === "correct"
                ? "bg-emerald-50/90 dark:bg-emerald-900/40 ring-2 ring-emerald-400"
                : lastAnswer === "wrong"
                  ? "bg-red-50/90 dark:bg-red-900/40 ring-2 ring-red-400"
                  : "bg-white/90 dark:bg-slate-800/90"
            }`}
          >
            <div className="flex h-28 w-28 sm:h-36 sm:w-36 items-center justify-center overflow-hidden rounded-xl bg-slate-50 dark:bg-slate-700 shadow-inner ring-1 ring-slate-200 dark:ring-slate-600">
              {rightItem.imageUrl && !isImageBroken[rightItem.id] ? (
                <img
                  src={rightItem.imageUrl}
                  alt={rightItem.itemName}
                  className="h-full w-full rounded-xl object-cover"
                  loading="lazy"
                  onError={() => setIsImageBroken((prev) => ({ ...prev, [rightItem.id]: true }))}
                />
              ) : (
                <span className="text-3xl">🛒</span>
              )}
            </div>
            <h3 className="mt-2 text-center text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 line-clamp-2">
              {rightItem.itemName}
            </h3>

            {revealedPrice !== null ? (
              <p className={`mt-1 text-xl sm:text-2xl font-black ${
                lastAnswer === "correct" ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
              }`}>
                ₪{revealedPrice.toFixed(2)}
              </p>
            ) : (
              <p className="mt-1 text-xl sm:text-2xl font-black text-slate-300 dark:text-slate-600">₪?.??</p>
            )}

            {lastAnswer && (
              <div className={`absolute -top-2 -end-2 flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-white shadow-md ${
                lastAnswer === "correct" ? "bg-emerald-500" : "bg-red-500"
              }`}>
                {lastAnswer === "correct" ? "✓" : "✗"}
              </div>
            )}
          </animated.div>
        </div>
      )}

      {/* Buttons — use regular buttons for reliable mobile touch */}
      {phase === "playing" && (
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => handleAnswer("higher")}
            className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-4 text-base font-bold text-white shadow-lg transition-all hover:shadow-xl active:scale-95 select-none touch-manipulation"
          >
            <span className="text-xl">↑</span>
            {t("higherLower.higher")}
          </button>
          <button
            onClick={() => handleAnswer("lower")}
            className="flex items-center justify-center gap-2 rounded-2xl bg-red-600 px-4 py-4 text-base font-bold text-white shadow-lg transition-all hover:shadow-xl active:scale-95 select-none touch-manipulation"
          >
            <span className="text-xl">↓</span>
            {t("higherLower.lower")}
          </button>
        </div>
      )}

      {/* Hint Text */}
      {phase === "playing" && (
        <p className="text-center text-xs text-slate-400 dark:text-slate-500">
          {t("higherLower.subtitle")}
        </p>
      )}
    </section>
  );
}
