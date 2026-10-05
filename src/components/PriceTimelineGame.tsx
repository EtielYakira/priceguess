import { useCallback, useEffect, useRef, useState } from "react";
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

type Phase = "ordering" | "results";

export default function PriceTimelineGame({ initialItems }: Props) {
  const [items, setItems] = useState<Item[]>(() => initialItems.slice(0, 5));
  const [order, setOrder] = useState<number[]>(() =>
    initialItems.slice(0, 5).map((i) => i.id)
  );
  const [phase, setPhase] = useState<Phase>("ordering");
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(1);
  const [totalScore, setTotalScore] = useState(0);
  const [startTime, setStartTime] = useState(() => Date.now());
  const [timeTaken, setTimeTaken] = useState(0);
  const [isImageBroken, setIsImageBroken] = useState<Record<number, boolean>>({});
  const [selectedSwap, setSelectedSwap] = useState<number | null>(null);

  const { trigger: haptic } = useWebHaptics({ showSwitch: false });

  const headerSpring = useSpringIn(0);
  const gridSpring = useSpringIn(100);
  const [submitBtnStyle, submitBounce] = useScaleBounce();
  const resultSpring = usePopIn(0);

  // Timer display
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (phase !== "ordering") return;
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, startTime]);

  const handleSwap = (index: number) => {
    if (phase !== "ordering") return;

    if (selectedSwap === null) {
      setSelectedSwap(index);
      haptic("light");
    } else if (selectedSwap === index) {
      setSelectedSwap(null);
    } else {
      // Swap the two items
      setOrder((prev) => {
        const next = [...prev];
        const temp = next[selectedSwap];
        next[selectedSwap] = next[index];
        next[index] = temp;
        return next;
      });
      setSelectedSwap(null);
      haptic("light");
    }
  };

  const handleMoveUp = (index: number) => {
    if (index === 0 || phase !== "ordering") return;
    setOrder((prev) => {
      const next = [...prev];
      [next[index - 1], next[index]] = [next[index], next[index - 1]];
      return next;
    });
    haptic("light");
  };

  const handleMoveDown = (index: number) => {
    if (index >= order.length - 1 || phase !== "ordering") return;
    setOrder((prev) => {
      const next = [...prev];
      [next[index], next[index + 1]] = [next[index + 1], next[index]];
      return next;
    });
    haptic("light");
  };

  const handleSubmit = () => {
    if (phase !== "ordering") return;
    submitBounce();

    const time = Math.floor((Date.now() - startTime) / 1000);
    setTimeTaken(time);

    // Check how many are in correct position
    const correctOrder = [...items].sort((a, b) => a.targetPrice - b.targetPrice).map((i) => i.id);
    let correct = 0;
    for (let i = 0; i < order.length; i++) {
      if (order[i] === correctOrder[i]) correct++;
    }

    // Bonus: check if entire order is correct (even if shifted positions)
    const isFullyCorrect = correct === items.length;

    // Speed bonus: faster = more points
    const baseScore = correct;
    const speedBonus = isFullyCorrect ? Math.max(0, 30 - time) : 0;
    const roundScore = baseScore + speedBonus;

    setScore(roundScore);
    setTotalScore((prev) => prev + roundScore);
    setPhase("results");

    if (isFullyCorrect) {
      haptic("success");
      confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 }, colors: ["#2563eb", "#60a5fa", "#10b981", "#f59e0b"] });
    } else if (correct >= 3) {
      haptic("success");
    } else {
      haptic("warning");
    }
  };

  const handleNextRound = useCallback(async () => {
    try {
      const resp = await fetch("/api/random-items?count=5");
      const data = await resp.json();
      if (data.items?.length >= 5) {
        const newItems = data.items.slice(0, 5);
        setItems(newItems);
        // Shuffle the order randomly
        const ids = newItems.map((i: Item) => i.id);
        for (let i = ids.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [ids[i], ids[j]] = [ids[j], ids[i]];
        }
        setOrder(ids);
      }
    } catch {}
    setPhase("ordering");
    setStartTime(Date.now());
    setElapsed(0);
    setRound((prev) => prev + 1);
    setSelectedSwap(null);
    setIsImageBroken({});
  }, []);

  const correctOrder = [...items].sort((a, b) => a.targetPrice - b.targetPrice).map((i) => i.id);

  const getItemById = (id: number) => items.find((i) => i.id === id);

  const shareText = `${t("priceTimeline.title")} 🏷️\n${t("dragSort.score")}: ${score} (${timeTaken}s)\nhttps://price.etiel.dev/price-timeline`;

  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-4">
      {/* Header */}
      <animated.div
        style={headerSpring}
        className="flex items-center justify-between rounded-2xl bg-white/90 dark:bg-slate-800/90 p-3 shadow-lg backdrop-blur-md"
      >
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {t("multiplayer.round", { current: round, total: "∞" })}
          </p>
          <p className="text-lg font-bold text-slate-700 dark:text-slate-300">
            {t("dragSort.score")}: {totalScore}
          </p>
        </div>
        <div className="text-end">
          <p className="text-xs font-bold uppercase text-slate-400 dark:text-slate-500">
            {phase === "ordering" ? `⏱️ ${elapsed}s` : `⏱️ ${timeTaken}s`}
          </p>
        </div>
      </animated.div>

      {/* Instruction */}
      {phase === "ordering" && (
        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          {t("priceTimeline.hint")}
        </p>
      )}

      {/* Items list — reorderable */}
      <animated.div style={gridSpring} className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">💰 {t("priceTimeline.cheapest")}</span>
          <span className="text-[10px] text-slate-400">→</span>
          <span className="text-[10px] font-bold text-red-600 dark:text-red-400">{t("priceTimeline.expensive")} 💎</span>
        </div>
        {order.map((itemId, index) => {
          const item = getItemById(itemId);
          if (!item) return null;

          const isSelected = selectedSwap === index;
          const isCorrectPosition = phase === "results" && correctOrder[index] === itemId;
          const correctIdx = phase === "results" ? correctOrder.indexOf(itemId) : -1;

          return (
            <div
              key={itemId}
              className={`flex items-center gap-2 rounded-xl p-2 transition-all duration-200 ${
                phase === "results"
                  ? isCorrectPosition
                    ? "border-2 border-emerald-300 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-900/30"
                    : "border-2 border-red-300 dark:border-red-600 bg-red-50 dark:bg-red-900/30"
                  : isSelected
                    ? "border-2 border-blue-500 bg-blue-50 dark:bg-blue-900/30 shadow-md scale-[1.02]"
                    : "border-2 border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 hover:shadow-sm"
              }`}
            >
              {/* Position number */}
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                phase === "results"
                  ? isCorrectPosition ? "bg-emerald-500 text-white" : "bg-red-500 text-white"
                  : "bg-slate-200 dark:bg-slate-600 text-slate-600 dark:text-slate-300"
              }`}>
                {index + 1}
              </span>

              {/* Product image */}
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-50 dark:bg-slate-600">
                {item.imageUrl && !isImageBroken[item.id] ? (
                  <img src={item.imageUrl} alt={item.itemName} className="h-full w-full rounded-lg object-cover" onError={() => setIsImageBroken((p) => ({ ...p, [item.id]: true }))} />
                ) : <span className="text-lg">🛒</span>}
              </div>

              {/* Name */}
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 line-clamp-2 leading-tight">{item.itemName}</span>
                {phase === "results" && (
                  <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">₪{item.targetPrice.toFixed(2)}</span>
                )}
              </div>

              {/* Controls */}
              {phase === "ordering" && (
                <div className="flex flex-col gap-0.5 shrink-0">
                  <button
                    onClick={() => handleMoveUp(index)}
                    disabled={index === 0}
                    className="flex h-6 w-6 items-center justify-center rounded bg-slate-100 dark:bg-slate-600 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-200 active:scale-90 disabled:opacity-30 touch-manipulation"
                  >↑</button>
                  <button
                    onClick={() => handleMoveDown(index)}
                    disabled={index >= order.length - 1}
                    className="flex h-6 w-6 items-center justify-center rounded bg-slate-100 dark:bg-slate-600 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-200 active:scale-90 disabled:opacity-30 touch-manipulation"
                  >↓</button>
                </div>
              )}

              {/* Result indicator */}
              {phase === "results" && !isCorrectPosition && (
                <span className="shrink-0 text-[10px] font-bold text-red-500">#{correctIdx + 1}</span>
              )}
            </div>
          );
        })}
      </animated.div>

      {/* Submit */}
      {phase === "ordering" && (
        <button
          onClick={handleSubmit}
          className="h-12 rounded-2xl bg-neon text-neon-ink px-6 py-3 text-sm font-extrabold neon-glow transition-all hover:brightness-110 active:scale-95 touch-manipulation"
        >
          {t("priceTimeline.check")}
        </button>
      )}

      {/* Results */}
      {phase === "results" && (
        <animated.div
          style={resultSpring}
          className={`rounded-2xl border-2 p-4 text-center shadow-lg ${
            score >= items.length + 10
              ? "border-emerald-300 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-900/30"
              : score >= 3
                ? "border-amber-300 dark:border-amber-600 bg-amber-50 dark:bg-amber-900/30"
                : "border-red-300 dark:border-red-600 bg-red-50 dark:bg-red-900/30"
          }`}
        >
          <p className="text-3xl mb-1">{score >= items.length + 10 ? "🎯" : score >= 3 ? "👏" : "😅"}</p>
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">
            {score} {t("game.points")}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {correctOrder.filter((id, i) => order[i] === id).length}/{items.length} {t("dragSort.correct")} | ⏱️ {timeTaken}s
          </p>
          <div className="mt-3 flex flex-col items-center gap-2">
            <ShareButton text={shareText} />
            <button
              onClick={handleNextRound}
              className="h-11 rounded-xl bg-neon text-neon-ink px-6 py-2.5 text-sm font-extrabold neon-glow transition-all hover:brightness-110 active:scale-95 touch-manipulation"
            >
              {t("dragSort.playAgain")}
            </button>
          </div>
        </animated.div>
      )}
    </section>
  );
}
