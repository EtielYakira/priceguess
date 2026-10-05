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

type Phase = "building" | "revealing" | "results";

export default function CartBuilderGame({ initialItems }: Props) {
  const [items, setItems] = useState<Item[]>(initialItems.slice(0, 12));
  const [target] = useState(() => Math.floor(Math.random() * 201) + 100); // 100-300
  const [cart, setCart] = useState<Set<number>>(new Set());
  const [phase, setPhase] = useState<Phase>("building");
  const [revealIndex, setRevealIndex] = useState(-1);
  const [cartTotal, setCartTotal] = useState(0);
  const [round, setRound] = useState(1);
  const [isImageBroken, setIsImageBroken] = useState<Record<number, boolean>>({});

  const { trigger: haptic } = useWebHaptics({ showSwitch: false });

  const headerSpring = useSpringIn(0);
  const gridSpring = useSpringIn(100);
  const [checkoutBtnStyle, checkoutBounce] = useScaleBounce();
  const resultSpring = usePopIn(0);

  const toggleItem = (id: number) => {
    if (phase !== "building") return;
    setCart((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
        haptic("light");
      } else {
        next.add(id);
        haptic("light");
      }
      return next;
    });
  };

  const cartItems = items.filter((i) => cart.has(i.id));
  const actualTotal = cartItems.reduce((sum, i) => sum + i.targetPrice, 0);

  const handleCheckout = () => {
    if (cart.size === 0) return;
    checkoutBounce();
    setPhase("revealing");

    // Reveal items one by one
    let idx = 0;
    const cartItemsList = [...cartItems];
    let runningTotal = 0;

    const revealNext = () => {
      if (idx >= cartItemsList.length) {
        // All revealed
        setTimeout(() => {
          setCartTotal(runningTotal);
          setPhase("results");

          const diff = Math.abs(runningTotal - target);
          const pct = (diff / target) * 100;

          if (pct <= 5) {
            haptic("success");
            confetti({ particleCount: 100, spread: 80, origin: { y: 0.6 }, colors: ["#2563eb", "#60a5fa", "#10b981", "#f59e0b"] });
          } else if (runningTotal <= target) {
            haptic("success");
          } else {
            haptic("error");
          }
        }, 500);
        return;
      }

      runningTotal += cartItemsList[idx].targetPrice;
      setCartTotal(runningTotal);
      setRevealIndex(idx);
      idx++;
      setTimeout(revealNext, 600);
    };

    setTimeout(revealNext, 300);
  };

  const getResultLabel = () => {
    const diff = Math.abs(actualTotal - target);
    const pct = (diff / target) * 100;
    if (actualTotal > target) return t("cartBuilder.bust");
    if (pct <= 5) return t("cartBuilder.perfect");
    if (pct <= 15) return t("cartBuilder.great");
    return t("cartBuilder.tooLow");
  };

  const handleNewRound = useCallback(async () => {
    try {
      const resp = await fetch("/api/random-items?count=12");
      const data = await resp.json();
      if (data.items?.length >= 12) {
        setItems(data.items.slice(0, 12));
      }
    } catch {}
    setCart(new Set());
    setPhase("building");
    setRevealIndex(-1);
    setCartTotal(0);
    setRound((prev) => prev + 1);
    setIsImageBroken({});
  }, []);

  const isBust = actualTotal > target;
  const diff = Math.abs(actualTotal - target);
  const pct = (diff / target) * 100;

  const shareText = `${t("cartBuilder.title")} 🛒\n${t("cartBuilder.target")}: ₪${target}\n${t("cartBuilder.cartTotal")}: ₪${actualTotal.toFixed(2)} ${isBust ? "💥" : pct <= 5 ? "🎯" : "✨"}\nhttps://price.etiel.dev/cart-builder`;

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      {/* Target */}
      <animated.div
        style={headerSpring}
        className="flex items-center justify-between rounded-2xl bg-white/90 dark:bg-slate-800/90 p-4 shadow-lg backdrop-blur-md"
      >
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {t("cartBuilder.target")}
          </p>
          <p className="text-3xl font-black text-blue-600 dark:text-blue-400">₪{target}</p>
        </div>
        <div className="text-end">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {t("cartBuilder.yourCart")} ({cart.size})
          </p>
          <p className="text-2xl font-black text-slate-900 dark:text-slate-100">
            {phase === "building" ? "₪???" : `₪${cartTotal.toFixed(2)}`}
          </p>
        </div>
      </animated.div>

      {/* Item Grid */}
      <animated.div
        style={gridSpring}
        className="grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-3"
      >
        {items.map((item, idx) => {
          const inCart = cart.has(item.id);
          const isRevealed = phase !== "building" && inCart && cartItems.indexOf(item) <= revealIndex;
          const isRevealingNow = phase === "revealing" && inCart && cartItems.indexOf(item) === revealIndex;

          return (
            <button
              key={item.id}
              onClick={() => toggleItem(item.id)}
              disabled={phase !== "building"}
              className={`relative flex flex-col items-center rounded-xl p-2 transition-all duration-200 ${
                inCart
                  ? isRevealed
                    ? "border-2 border-blue-400 bg-blue-50 dark:bg-blue-900/30 shadow-md"
                    : "border-2 border-blue-500 bg-blue-50 dark:bg-blue-900/30 shadow-md scale-[1.02]"
                  : "border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-blue-300 hover:shadow-md"
              } ${isRevealingNow ? "animate-pulse" : ""} ${
                phase !== "building" && !inCart ? "opacity-40" : ""
              }`}
            >
              <div className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center overflow-hidden rounded-lg bg-slate-50 dark:bg-slate-700">
                {item.imageUrl && !isImageBroken[item.id] ? (
                  <img
                    src={item.imageUrl}
                    alt={item.itemName}
                    className="h-full w-full rounded-lg object-cover"
                    loading="lazy"
                    onError={() => setIsImageBroken((prev) => ({ ...prev, [item.id]: true }))}
                  />
                ) : (
                  <span className="text-2xl">🛒</span>
                )}
              </div>
              <p className="mt-1 text-[10px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200 line-clamp-2 text-center leading-tight">
                {item.itemName}
              </p>

              {/* Revealed price */}
              {isRevealed && (
                <p className="mt-0.5 text-xs font-bold text-blue-600 dark:text-blue-400">
                  ₪{item.targetPrice.toFixed(2)}
                </p>
              )}

              {/* Cart indicator */}
              {inCart && (
                <div className="absolute -top-1.5 -end-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white shadow">
                  ✓
                </div>
              )}
            </button>
          );
        })}
      </animated.div>

      {/* Checkout Button */}
      {phase === "building" && (
        <animated.button
          style={checkoutBtnStyle}
          onClick={handleCheckout}
          disabled={cart.size === 0}
          className="h-12 rounded-2xl bg-neon text-neon-ink px-6 py-3 text-sm font-extrabold neon-glow transition-all hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-300 dark:disabled:bg-slate-600 disabled:shadow-none disabled:text-slate-500"
        >
          {t("cartBuilder.checkout")} ({cart.size} {t("cartBuilder.items")})
        </animated.button>
      )}

      {/* Results */}
      {phase === "results" && (
        <animated.div
          style={resultSpring}
          className={`rounded-2xl border-2 p-5 text-center shadow-lg ${
            isBust
              ? "border-red-300 dark:border-red-600 bg-red-50 dark:bg-red-900/30"
              : pct <= 5
                ? "border-emerald-300 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-900/30"
                : pct <= 15
                  ? "border-amber-300 dark:border-amber-600 bg-amber-50 dark:bg-amber-900/30"
                  : "border-blue-300 dark:border-blue-600 bg-blue-50 dark:bg-blue-900/30"
          }`}
        >
          <p className="text-3xl mb-1">
            {isBust ? "💥" : pct <= 5 ? "🎯" : pct <= 15 ? "✨" : "🤔"}
          </p>
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">
            {getResultLabel()}
          </h3>
          <div className="mt-2 flex items-center justify-center gap-4 text-sm">
            <div>
              <span className="text-slate-500 dark:text-slate-400">{t("cartBuilder.target")}: </span>
              <span className="font-bold text-blue-600">₪{target}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">{t("cartBuilder.cartTotal")}: </span>
              <span className={`font-bold ${isBust ? "text-red-600" : "text-emerald-600"}`}>
                ₪{actualTotal.toFixed(2)}
              </span>
            </div>
          </div>
          {!isBust && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t("cartBuilder.difference")}: ₪{diff.toFixed(2)} ({pct.toFixed(1)}%)
            </p>
          )}
          <div className="mt-4 flex flex-col items-center gap-2">
            <ShareButton text={shareText} />
            <button
              onClick={handleNewRound}
              className="h-11 rounded-xl bg-neon text-neon-ink px-6 py-2.5 text-sm font-extrabold neon-glow transition-all hover:brightness-110 active:scale-95"
            >
              {t("cartBuilder.playAgain")}
            </button>
          </div>
        </animated.div>
      )}
    </section>
  );
}
