import { useEffect, useState } from "react";
import { animated } from "@react-spring/web";
import { useSpringIn, useScaleBounce, usePopIn } from "../hooks/useAnimations";
import { t } from "../i18n/t";

type Item = { challengeId: number; itemName: string; imageUrl: string | null };

type Props = {
  roundData: {
    target: number;
    items: Item[];
    timeLimit: number;
    scores: Record<string, number>;
  };
  result: {
    target: number;
    playerTotals: Record<string, number>;
    playerItems: Record<string, number[]>;
    prices: Record<number, number>;
    winner: string | null;
    scores: Record<string, number>;
  } | null;
  myPlayerId: string;
  onAnswer: (selectedIds: number[]) => void;
  disabled: boolean;
};

export default function CartBuilderRound({ roundData, result, myPlayerId, onAnswer, disabled }: Props) {
  const [cart, setCart] = useState<Set<number>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [timeLeft, setTimeLeft] = useState(roundData.timeLimit);
  const [isImageBroken, setIsImageBroken] = useState<Record<number, boolean>>({});

  const headerSpring = useSpringIn(0);
  const gridSpring = useSpringIn(100);
  const [checkoutBtnStyle, checkoutBounce] = useScaleBounce();
  const resultSpring = usePopIn(0);

  // Timer countdown
  useEffect(() => {
    if (submitted || result || disabled) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          // Auto submit
          clearInterval(interval);
          if (!submitted) {
            setSubmitted(true);
            onAnswer([...cart]);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [submitted, result, disabled]);

  const toggleItem = (id: number) => {
    if (submitted || disabled || result) return;
    setCart((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCheckout = () => {
    if (submitted || disabled || cart.size === 0) return;
    checkoutBounce();
    setSubmitted(true);
    onAnswer([...cart]);
  };

  const myTotal = result?.playerTotals[myPlayerId];
  const isWinner = result?.winner === myPlayerId;
  const isBust = myTotal != null && myTotal > roundData.target;

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <animated.div style={headerSpring} className="flex items-center justify-between rounded-xl bg-white/90 dark:bg-slate-800/90 px-4 py-3 shadow-md backdrop-blur">
        <div>
          <p className="text-xs font-bold uppercase text-slate-400">{t("cartBuilder.target")}</p>
          <p className="text-2xl font-black text-blue-600 dark:text-blue-400">₪{roundData.target}</p>
        </div>
        <div className="text-end">
          {!result && (
            <div className={`text-lg font-bold ${timeLeft <= 10 ? "text-red-600 animate-pulse" : "text-slate-700 dark:text-slate-300"}`}>
              ⏱️ {timeLeft}s
            </div>
          )}
          <p className="text-xs text-slate-400">{t("cartBuilder.yourCart")} ({cart.size})</p>
        </div>
      </animated.div>

      {/* Items Grid */}
      <animated.div style={gridSpring} className="grid grid-cols-3 sm:grid-cols-4 gap-2">
        {roundData.items.map((item) => {
          const inCart = cart.has(item.challengeId);
          const price = result?.prices[item.challengeId];
          const isMyItem = result?.playerItems[myPlayerId]?.includes(item.challengeId);

          return (
            <button
              key={item.challengeId}
              onClick={() => toggleItem(item.challengeId)}
              disabled={submitted || disabled || !!result}
              className={`relative flex flex-col items-center rounded-xl p-2 transition-all duration-200 ${
                inCart
                  ? "border-2 border-blue-500 bg-blue-50 dark:bg-blue-900/30 shadow-md"
                  : "border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-blue-300 hover:shadow-md"
              } ${result && !isMyItem ? "opacity-40" : ""}`}
            >
              <div className="flex h-14 w-14 sm:h-18 sm:w-18 items-center justify-center overflow-hidden rounded-lg bg-slate-50 dark:bg-slate-700">
                {item.imageUrl && !isImageBroken[item.challengeId] ? (
                  <img src={item.imageUrl} alt={item.itemName} className="h-full w-full rounded-lg object-cover" onError={() => setIsImageBroken((p) => ({ ...p, [item.challengeId]: true }))} />
                ) : <span className="text-xl">🛒</span>}
              </div>
              <p className="mt-1 text-[10px] font-semibold text-slate-700 dark:text-slate-200 line-clamp-2 text-center leading-tight">{item.itemName}</p>
              {price != null && <p className="text-xs font-bold text-blue-600">₪{price.toFixed(2)}</p>}
              {inCart && <div className="absolute -top-1 -end-1 flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-[8px] font-bold text-white">✓</div>}
            </button>
          );
        })}
      </animated.div>

      {/* Checkout */}
      {!submitted && !result && (
        <animated.button style={checkoutBtnStyle} onClick={handleCheckout} disabled={cart.size === 0 || disabled} className="h-12 rounded-2xl bg-neon text-neon-ink px-6 py-3 text-sm font-extrabold neon-glow transition-all hover:brightness-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed">
          {t("cartBuilder.checkout")} ({cart.size})
        </animated.button>
      )}

      {submitted && !result && (
        <p className="text-center text-xs text-slate-400 animate-pulse">{t("game.maxAttemptsReached")}</p>
      )}

      {/* Result */}
      {result && (
        <animated.div style={resultSpring} className={`rounded-2xl border-2 p-4 text-center shadow-lg ${
          isWinner ? "border-emerald-300 bg-emerald-50 dark:bg-emerald-900/30" : "border-red-300 bg-red-50 dark:bg-red-900/30"
        }`}>
          <p className="text-2xl mb-1">{isBust ? "💥" : isWinner ? "🎯" : "😅"}</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {t("cartBuilder.target")}: ₪{roundData.target} | {t("cartBuilder.cartTotal")}: ₪{myTotal?.toFixed(2)}
          </p>
        </animated.div>
      )}
    </div>
  );
}
