import { useState } from "react";
import { animated } from "@react-spring/web";
import { useSpringIn, useScaleBounce } from "../hooks/useAnimations";
import { t } from "../i18n/t";

type Item = { challengeId: number; itemName: string; imageUrl: string | null };

type Props = {
  roundData: {
    threshold: number;
    items: Item[];
    scores: Record<string, number>;
  };
  result: {
    correctPlacements: Record<number, "below" | "above">;
    playerScores: Record<string, number>;
    prices: Record<number, number>;
    scores: Record<string, number>;
  } | null;
  myPlayerId: string;
  onAnswer: (placements: Record<number, "below" | "above">) => void;
  disabled: boolean;
};

export default function DragSortRound({ roundData, result, myPlayerId, onAnswer, disabled }: Props) {
  const [placements, setPlacements] = useState<Record<number, "below" | "above">>({});
  const [submitted, setSubmitted] = useState(false);

  const headerSpring = useSpringIn(0);
  const [submitBtnStyle, submitBounce] = useScaleBounce();

  const allPlaced = roundData.items.every((i) => placements[i.challengeId] != null);

  const handleTapPlace = (id: number) => {
    if (submitted || disabled) return;
    setPlacements((prev) => {
      const current = prev[id];
      if (!current) return { ...prev, [id]: "below" };
      if (current === "below") return { ...prev, [id]: "above" };
      const { [id]: _, ...rest } = prev;
      return rest;
    });
  };

  const handleSubmit = () => {
    if (!allPlaced || submitted || disabled) return;
    submitBounce();
    setSubmitted(true);
    onAnswer(placements);
  };

  const belowItems = roundData.items.filter((i) => placements[i.challengeId] === "below");
  const aboveItems = roundData.items.filter((i) => placements[i.challengeId] === "above");
  const unplacedItems = roundData.items.filter((i) => !placements[i.challengeId]);

  return (
    <div className="flex flex-col gap-4">
      {/* Threshold */}
      <animated.div style={headerSpring} className="flex items-center justify-between rounded-xl bg-white/90 dark:bg-slate-800/90 px-4 py-3 shadow-md backdrop-blur">
        <div>
          <p className="text-xs font-bold uppercase text-slate-400">{t("dragSort.threshold")}</p>
          <p className="text-2xl font-black text-blue-600 dark:text-blue-400">₪{roundData.threshold.toFixed(2)}</p>
        </div>
        {result && (
          <p className="text-lg font-bold text-slate-700 dark:text-slate-300">
            {result.playerScores[myPlayerId] ?? 0}/{roundData.items.length}
          </p>
        )}
      </animated.div>

      {/* Drop Zones */}
      <div className="grid grid-cols-2 gap-3">
        <div className="min-h-[120px] rounded-2xl border-2 border-dashed border-red-200 dark:border-red-800 bg-red-50/30 dark:bg-red-900/10 p-2">
          <p className="mb-1 text-center text-xs font-bold text-red-600 dark:text-red-400">↓ {t("dragSort.below")} ₪{roundData.threshold.toFixed(2)}</p>
          <div className="flex flex-wrap gap-1 justify-center">
            {belowItems.map((item) => (
              <ItemChip key={item.challengeId} item={item} zone="below" result={result} threshold={roundData.threshold} onClick={() => handleTapPlace(item.challengeId)} canClick={!submitted && !disabled} />
            ))}
          </div>
        </div>
        <div className="min-h-[120px] rounded-2xl border-2 border-dashed border-emerald-200 dark:border-emerald-800 bg-emerald-50/30 dark:bg-emerald-900/10 p-2">
          <p className="mb-1 text-center text-xs font-bold text-emerald-600 dark:text-emerald-400">↑ {t("dragSort.above")} ₪{roundData.threshold.toFixed(2)}</p>
          <div className="flex flex-wrap gap-1 justify-center">
            {aboveItems.map((item) => (
              <ItemChip key={item.challengeId} item={item} zone="above" result={result} threshold={roundData.threshold} onClick={() => handleTapPlace(item.challengeId)} canClick={!submitted && !disabled} />
            ))}
          </div>
        </div>
      </div>

      {/* Unplaced */}
      {!submitted && unplacedItems.length > 0 && (
        <div className="rounded-xl bg-white/90 dark:bg-slate-800/90 p-3 shadow-md backdrop-blur">
          <p className="mb-2 text-center text-xs text-slate-400">{t("dragSort.dragHint")}</p>
          <div className="flex flex-wrap gap-2 justify-center">
            {unplacedItems.map((item) => (
              <button key={item.challengeId} onClick={() => handleTapPlace(item.challengeId)} className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 px-2 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:scale-105 active:scale-95 transition-all">
                {item.imageUrl ? <img src={item.imageUrl} alt="" className="h-6 w-6 rounded object-cover" /> : <span>🛒</span>}
                <span className="line-clamp-1 max-w-[70px]">{item.itemName}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Submit */}
      {!submitted && !result && (
        <animated.button style={submitBtnStyle} onClick={handleSubmit} disabled={!allPlaced || disabled} className="h-12 rounded-2xl bg-neon text-neon-ink px-6 py-3 text-sm font-extrabold neon-glow transition-all hover:brightness-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed">
          {t("dragSort.submit")} ({Object.keys(placements).length}/{roundData.items.length})
        </animated.button>
      )}

      {submitted && !result && (
        <p className="text-center text-xs text-slate-400 animate-pulse">{t("game.maxAttemptsReached")}</p>
      )}
    </div>
  );
}

function ItemChip({ item, zone, result, threshold, onClick, canClick }: {
  item: Item; zone: "below" | "above"; result: any; threshold: number; onClick: () => void; canClick: boolean;
}) {
  const isCorrect = result && result.correctPlacements[item.challengeId] === zone;
  const price = result?.prices[item.challengeId];

  return (
    <button onClick={canClick ? onClick : undefined} className={`flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs transition-all ${
      result ? (isCorrect ? "border border-emerald-300 bg-emerald-50 dark:bg-emerald-900/30" : "border border-red-300 bg-red-50 dark:bg-red-900/30")
      : "border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 cursor-pointer hover:scale-105"
    }`}>
      {item.imageUrl ? <img src={item.imageUrl} alt="" className="h-5 w-5 rounded object-cover" /> : <span>🛒</span>}
      <span className="font-semibold text-slate-700 dark:text-slate-200 line-clamp-1 max-w-[50px]">{item.itemName}</span>
      {price != null && <span className="text-[10px] text-slate-500">₪{price.toFixed(2)}</span>}
      {result && <span className={`font-bold ${isCorrect ? "text-emerald-600" : "text-red-600"}`}>{isCorrect ? "✓" : "✗"}</span>}
    </button>
  );
}
