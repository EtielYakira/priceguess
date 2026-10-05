import { useCallback, useState } from "react";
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

type Placement = "below" | "above" | null;
type Phase = "sorting" | "results";

export default function DragSortGame({ initialItems }: Props) {
  const [items, setItems] = useState<Item[]>(initialItems.slice(0, 8));
  const [threshold, setThreshold] = useState(() => {
    const prices = initialItems.slice(0, 8).map((i) => i.targetPrice);
    const median = prices.sort((a, b) => a - b)[Math.floor(prices.length / 2)];
    return Math.round(median * 100) / 100;
  });
  const [placements, setPlacements] = useState<Record<number, Placement>>({});
  const [phase, setPhase] = useState<Phase>("sorting");
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(1);
  const [totalScore, setTotalScore] = useState(0);
  const [draggedItem, setDraggedItem] = useState<number | null>(null);
  const [isImageBroken, setIsImageBroken] = useState<Record<number, boolean>>({});

  const { trigger: haptic } = useWebHaptics({ showSwitch: false });

  const headerSpring = useSpringIn(0);
  const cardsSpring = useSpringIn(100);
  const [submitBtnStyle, submitBounce] = useScaleBounce();
  const resultSpring = usePopIn(0);

  const allPlaced = items.every((item) => placements[item.id] != null);

  const handleDragStart = (id: number) => {
    setDraggedItem(id);
  };

  const handleDrop = (zone: "below" | "above") => {
    if (draggedItem === null) return;
    setPlacements((prev) => ({ ...prev, [draggedItem]: zone }));
    setDraggedItem(null);
    haptic("light");
  };

  const handleTapPlace = (id: number) => {
    setPlacements((prev) => {
      const current = prev[id];
      if (current === null || current === undefined) return { ...prev, [id]: "below" };
      if (current === "below") return { ...prev, [id]: "above" };
      return { ...prev, [id]: null };
    });
    haptic("light");
  };

  const handleSubmit = () => {
    if (!allPlaced) return;
    submitBounce();

    let correct = 0;
    for (const item of items) {
      const placement = placements[item.id];
      const isBelow = item.targetPrice < threshold;
      const isAbove = item.targetPrice >= threshold;
      if ((placement === "below" && isBelow) || (placement === "above" && isAbove)) {
        correct++;
      }
    }

    setScore(correct);
    setTotalScore((prev) => prev + correct);
    setPhase("results");

    if (correct === items.length) {
      haptic("success");
      confetti({ particleCount: 80, spread: 60, origin: { y: 0.7 }, colors: ["#2563eb", "#60a5fa", "#10b981"] });
    } else if (correct >= items.length * 0.75) {
      haptic("success");
    } else {
      haptic("warning");
    }
  };

  const handleNextRound = useCallback(async () => {
    try {
      const resp = await fetch("/api/random-items?count=8");
      const data = await resp.json();
      if (data.items?.length >= 8) {
        const newItems = data.items.slice(0, 8);
        setItems(newItems);
        const prices = newItems.map((i: Item) => i.targetPrice);
        const sorted = [...prices].sort((a, b) => a - b);
        const median = sorted[Math.floor(sorted.length / 2)];
        setThreshold(Math.round(median * 100) / 100);
      }
    } catch {}
    setPlacements({});
    setPhase("sorting");
    setRound((prev) => prev + 1);
    setDraggedItem(null);
    setIsImageBroken({});
  }, []);

  const shareText = `${t("dragSort.title")} 🏷️\n${t("dragSort.score")}: ${score}/8 (${t("multiplayer.round", { current: round, total: "∞" })})\nhttps://price.etiel.dev/drag-sort`;

  const belowItems = items.filter((i) => placements[i.id] === "below");
  const aboveItems = items.filter((i) => placements[i.id] === "above");
  const unplacedItems = items.filter((i) => placements[i.id] == null);

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      {/* Header with threshold */}
      <animated.div
        style={headerSpring}
        className="flex items-center justify-between rounded-2xl bg-white/90 dark:bg-slate-800/90 p-3 shadow-lg backdrop-blur-md"
      >
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {t("dragSort.threshold")}
          </p>
          <p className="text-2xl font-black text-blue-600 dark:text-blue-400">₪{threshold.toFixed(2)}</p>
        </div>
        <div className="text-end">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {t("multiplayer.round", { current: round, total: "∞" })}
          </p>
          <p className="text-lg font-bold text-slate-700 dark:text-slate-300">
            {t("dragSort.score")}: {totalScore}
          </p>
        </div>
      </animated.div>

      {/* Drop Zones */}
      <animated.div style={cardsSpring} className="grid grid-cols-2 gap-3">
        {/* Below Zone */}
        <div
          className={`min-h-[160px] rounded-2xl border-2 border-dashed p-3 transition-colors ${
            draggedItem !== null
              ? "border-red-400 bg-red-50/50 dark:bg-red-900/20"
              : "border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50"
          }`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => handleDrop("below")}
        >
          <p className="mb-2 text-center text-xs font-bold text-red-600 dark:text-red-400">
            ↓ {t("dragSort.below")} ₪{threshold.toFixed(2)}
          </p>
          <div className="flex flex-col gap-2">
            {belowItems.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                zone="below"
                phase={phase}
                threshold={threshold}
                isImageBroken={isImageBroken[item.id]}
                onImageError={() => setIsImageBroken((prev) => ({ ...prev, [item.id]: true }))}
                onClick={() => phase === "sorting" && setPlacements((prev) => ({ ...prev, [item.id]: "above" }))}
                actionLabel="→ מעל"
              />
            ))}
          </div>
        </div>

        {/* Above Zone */}
        <div
          className={`min-h-[160px] rounded-2xl border-2 border-dashed p-3 transition-colors ${
            draggedItem !== null
              ? "border-emerald-400 bg-emerald-50/50 dark:bg-emerald-900/20"
              : "border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50"
          }`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => handleDrop("above")}
        >
          <p className="mb-2 text-center text-xs font-bold text-emerald-600 dark:text-emerald-400">
            ↑ {t("dragSort.above")} ₪{threshold.toFixed(2)}
          </p>
          <div className="flex flex-col gap-2">
            {aboveItems.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                zone="above"
                phase={phase}
                threshold={threshold}
                isImageBroken={isImageBroken[item.id]}
                onImageError={() => setIsImageBroken((prev) => ({ ...prev, [item.id]: true }))}
                onClick={() => phase === "sorting" && setPlacements((prev) => ({ ...prev, [item.id]: "below" }))}
                actionLabel="→ מתחת"
              />
            ))}
          </div>
        </div>
      </animated.div>

      {/* Unplaced Items — grid of cards with big images */}
      {phase === "sorting" && unplacedItems.length > 0 && (
        <div className="rounded-2xl bg-white/90 dark:bg-slate-800/90 p-4 shadow-lg backdrop-blur-md">
          <p className="mb-3 text-center text-xs font-semibold text-slate-400 dark:text-slate-500">
            {t("dragSort.dragHint")}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {unplacedItems.map((item) => (
              <div
                key={item.id}
                draggable
                onDragStart={() => handleDragStart(item.id)}
                className="flex flex-col items-center gap-1.5 rounded-xl border-2 border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 p-2 shadow-sm transition-all"
              >
                <div className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-50 dark:bg-slate-700">
                  {item.imageUrl && !isImageBroken[item.id] ? (
                    <img
                      src={item.imageUrl}
                      alt={item.itemName}
                      className="h-full w-full rounded-lg object-cover"
                      onError={() => setIsImageBroken((prev) => ({ ...prev, [item.id]: true }))}
                    />
                  ) : (
                    <span className="text-2xl">🛒</span>
                  )}
                </div>
                <span className="text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200 text-center leading-tight line-clamp-2 w-full">
                  {item.itemName}
                </span>
                <div className="flex gap-1 w-full">
                  <button
                    onClick={() => setPlacements((prev) => ({ ...prev, [item.id]: "below" }))}
                    className="flex-1 rounded-lg bg-red-100 dark:bg-red-900/40 px-1 py-1 text-[10px] font-bold text-red-600 dark:text-red-400 transition-all hover:bg-red-200 active:scale-95 touch-manipulation"
                  >
                    ↓ {t("dragSort.below")}
                  </button>
                  <button
                    onClick={() => setPlacements((prev) => ({ ...prev, [item.id]: "above" }))}
                    className="flex-1 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 px-1 py-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 transition-all hover:bg-emerald-200 active:scale-95 touch-manipulation"
                  >
                    ↑ {t("dragSort.above")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Submit Button */}
      {phase === "sorting" && (
        <animated.button
          style={submitBtnStyle}
          onClick={handleSubmit}
          disabled={!allPlaced}
          className="h-12 rounded-2xl bg-neon text-neon-ink px-6 py-3 text-sm font-extrabold neon-glow transition-all hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-300 dark:disabled:bg-slate-600 disabled:shadow-none disabled:text-slate-500"
        >
          {t("dragSort.submit")} ({Object.values(placements).filter(Boolean).length}/{items.length})
        </animated.button>
      )}

      {/* Results */}
      {phase === "results" && (
        <animated.div
          style={resultSpring}
          className={`rounded-2xl border-2 p-4 text-center shadow-lg ${
            score === items.length
              ? "border-emerald-300 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-900/30"
              : score >= items.length * 0.75
                ? "border-amber-300 dark:border-amber-600 bg-amber-50 dark:bg-amber-900/30"
                : "border-red-300 dark:border-red-600 bg-red-50 dark:bg-red-900/30"
          }`}
        >
          <p className="text-3xl mb-1">{score === items.length ? "🎉" : score >= items.length * 0.75 ? "👏" : "😅"}</p>
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">
            {score}/{items.length} {t("dragSort.correct")}
          </h3>
          <div className="mt-3 flex flex-col items-center gap-2">
            <ShareButton text={shareText} />
            <button
              onClick={handleNextRound}
              className="h-11 rounded-xl bg-neon text-neon-ink px-6 py-2.5 text-sm font-extrabold neon-glow transition-all hover:brightness-110 active:scale-95"
            >
              {t("dragSort.playAgain")}
            </button>
          </div>
        </animated.div>
      )}
    </section>
  );
}

/* ── Item Card — used in drop zones and results ── */
function ItemCard({
  item,
  zone,
  phase,
  threshold,
  isImageBroken,
  onImageError,
  onClick,
  actionLabel,
}: {
  item: Item;
  zone: "below" | "above";
  phase: Phase;
  threshold: number;
  isImageBroken?: boolean;
  onImageError: () => void;
  onClick: () => void;
  actionLabel?: string;
}) {
  const isCorrect = zone === "below"
    ? item.targetPrice < threshold
    : item.targetPrice >= threshold;
  const showResult = phase === "results";

  return (
    <div
      onClick={onClick}
      className={`flex items-center gap-2 rounded-xl p-2 transition-all ${
        phase === "sorting"
          ? "cursor-pointer border-2 border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 hover:scale-[1.02] hover:shadow-sm"
          : showResult && isCorrect
            ? "border-2 border-emerald-300 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-900/30"
            : showResult
              ? "border-2 border-red-300 dark:border-red-600 bg-red-50 dark:bg-red-900/30"
              : "border-2 border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700"
      }`}
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-50 dark:bg-slate-600">
        {item.imageUrl && !isImageBroken ? (
          <img src={item.imageUrl} alt="" className="h-full w-full rounded-lg object-cover" onError={onImageError} />
        ) : (
          <span className="text-sm">🛒</span>
        )}
      </div>
      <div className="flex flex-col min-w-0 flex-1">
        <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-tight line-clamp-2">{item.itemName}</span>
        {showResult && (
          <span className="text-[10px] font-mono text-slate-500">₪{item.targetPrice.toFixed(2)}</span>
        )}
      </div>
      {showResult && (
        <span className={`shrink-0 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white ${isCorrect ? "bg-emerald-500" : "bg-red-500"}`}>
          {isCorrect ? "✓" : "✗"}
        </span>
      )}
      {!showResult && actionLabel && (
        <span className="shrink-0 text-[10px] font-semibold text-blue-500 dark:text-blue-400">{actionLabel}</span>
      )}
    </div>
  );
}
