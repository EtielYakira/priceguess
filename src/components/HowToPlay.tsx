import { useEffect, useState } from "react";
import { animated, useSpring } from "@react-spring/web";
import { SPRING_CONFIGS } from "../hooks/useAnimations";
import { t } from "../i18n/t";

const STORAGE_KEY = "priceguess_how_to_play_seen";
const TTL_MS = 10 * 60 * 60 * 1000; // 10 hours

function shouldAutoOpen(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return true;
    const timestamp = Number(raw);
    if (Number.isNaN(timestamp)) return true;
    return Date.now() - timestamp > TTL_MS;
  } catch {
    return true;
  }
}

function markAsSeen() {
  try {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
  } catch {
    // localStorage not available
  }
}

export default function HowToPlay() {
  const [isOpen, setIsOpen] = useState(false);

  // Auto-open on mount if TTL expired
  useEffect(() => {
    if (shouldAutoOpen()) {
      setIsOpen(true);
    }
  }, []);

  const handleClose = () => {
    setIsOpen(false);
    markAsSeen();
  };

  // Modal spring animation
  const modalSpring = useSpring({
    opacity: isOpen ? 1 : 0,
    transform: isOpen ? "scale(1)" : "scale(0.85)",
    config: SPRING_CONFIGS.bouncy,
  });

  return (
    <div className="contents">
      {/* Trigger button */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="shrink-0 rounded-xl bg-white/90 dark:bg-slate-800/90 px-3 py-2 text-sm font-bold text-slate-700 dark:text-slate-200 shadow-md backdrop-blur transition-all duration-300 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:scale-105"
      >
        <span className="sm:hidden">❓</span>
        <span className="hidden sm:inline">❓ {t("footer.howToPlay")}</span>
      </button>

      {/* Modal */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <animated.div
            style={modalSpring}
            className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-800 p-6 sm:p-8 shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                🎯 {t("howToPlay.title")}
              </h2>
              <button
                type="button"
                onClick={handleClose}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 transition-all hover:bg-slate-200 dark:hover:bg-slate-600 hover:text-slate-700 dark:hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            {/* Solo mode */}
            <section className="mb-6">
              <h3 className="text-base font-bold text-blue-600 dark:text-blue-400 mb-3">
                🛒 {t("howToPlay.dailySolo")}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-3" dangerouslySetInnerHTML={{ __html: t("howToPlay.dailyDesc") }} />

              {/* Example guess rows */}
              <div className="space-y-2 mb-3">
                {/* Far guess */}
                <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-red-200 dark:border-red-700 bg-red-50 dark:bg-red-900/30 px-3 py-2">
                  <div className="text-start">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">₪5.90</p>
                    <p className="text-xs font-semibold text-red-600">
                      {t("game.far")} <span className="font-normal text-slate-400 dark:text-slate-500">({t("game.priceHigher")})</span>
                    </p>
                  </div>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-red-400 to-red-600 text-sm font-bold text-white shadow-md">
                    ↑
                  </span>
                </div>

                {/* Near guess */}
                <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-amber-200 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/30 px-3 py-2">
                  <div className="text-start">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">₪12.90</p>
                    <p className="text-xs font-semibold text-amber-600">
                      {t("game.close")} <span className="font-normal text-slate-400 dark:text-slate-500">({t("game.priceLower")})</span>
                    </p>
                  </div>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-amber-500 text-sm font-bold text-white shadow-md">
                    ↓
                  </span>
                </div>

                {/* Correct guess */}
                <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-emerald-200 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-900/30 px-3 py-2">
                  <div className="text-start">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">₪10.90</p>
                    <p className="text-xs font-semibold text-emerald-600">
                      {t("game.exact")}
                    </p>
                  </div>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-emerald-600 text-sm font-bold text-white shadow-md">
                    ✓
                  </span>
                </div>
              </div>

              {/* Legend */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-700/50 p-3 space-y-1.5">
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">{t("howToPlay.colorsTitle")}</p>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-red-400 shadow-sm" />
                  <span className="text-xs text-slate-600 dark:text-slate-400" dangerouslySetInnerHTML={{ __html: t("howToPlay.red") }} />
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-amber-400 shadow-sm" />
                  <span className="text-xs text-slate-600 dark:text-slate-400" dangerouslySetInnerHTML={{ __html: t("howToPlay.yellow") }} />
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-emerald-500 shadow-sm" />
                  <span className="text-xs text-slate-600 dark:text-slate-400" dangerouslySetInnerHTML={{ __html: t("howToPlay.green") }} />
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-sm">↑</span>
                  <span className="text-xs text-slate-600 dark:text-slate-400" dangerouslySetInnerHTML={{ __html: t("howToPlay.arrowUp") }} />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm">↓</span>
                  <span className="text-xs text-slate-600 dark:text-slate-400" dangerouslySetInnerHTML={{ __html: t("howToPlay.arrowDown") }} />
                </div>
              </div>
            </section>

            {/* Divider */}
            <hr className="border-slate-200 dark:border-slate-700 mb-6" />

            {/* 1v1 modes */}
            <section className="mb-4">
              <h3 className="text-base font-bold text-blue-600 dark:text-blue-400 mb-3">
                ⚔️ {t("howToPlay.oneVsOneTitle")}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
                {t("howToPlay.oneVsOneDesc")}
              </p>

              <div className="space-y-3">
                {/* Classic */}
                <div className="rounded-xl bg-blue-50 dark:bg-blue-900/30 p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-base">🎯</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{t("multiplayer.classic")}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {t("howToPlay.classicDesc")}
                  </p>
                </div>

                {/* Best of 3/5 */}
                <div className="rounded-xl bg-amber-50 dark:bg-amber-900/30 p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-base">🏅</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{t("multiplayer.bestOf3")} / {t("multiplayer.bestOf5")}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {t("howToPlay.bestOfDesc")}
                  </p>
                </div>

                {/* Picture Match */}
                <div className="rounded-xl bg-purple-50 dark:bg-purple-900/30 p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-base">🖼️</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{t("multiplayer.pictureMatch")}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {t("howToPlay.pictureMatchDesc")}
                  </p>
                </div>

                {/* Ranked */}
                <div className="rounded-xl bg-slate-50 dark:bg-slate-700/50 p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-base">🏆</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{t("multiplayer.ranked")}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {t("howToPlay.rankedDesc")}
                  </p>
                </div>
              </div>
            </section>

            {/* Close button */}
            <button
              type="button"
              onClick={handleClose}
              className="w-full rounded-2xl bg-gradient-to-r from-blue-600 to-blue-500 px-4 py-3 text-sm font-bold text-white shadow-md transition-all hover:from-blue-700 hover:to-blue-600 hover:shadow-lg active:scale-95"
            >
              {t("howToPlay.gotIt")}
            </button>
          </animated.div>
        </div>
      )}
    </div>
  );
}
