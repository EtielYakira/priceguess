import { animated } from "@react-spring/web";
import { usePopIn } from "../hooks/useAnimations";
import { t } from "../i18n/t";
import type { Verdict } from "../lib/verdict";

/**
 * Big bombastic headline reacting to a guess. Shown after each attempt and on
 * the final reveal. Tone drives the color/background.
 */
export default function VerdictBanner({
  verdict,
  compact = false,
}: {
  verdict: Verdict;
  compact?: boolean;
}) {
  const style = usePopIn(100);

  const toneClass =
    verdict.tone === "win"
      ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300"
      : verdict.tone === "close"
        ? "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-600 dark:bg-amber-900/30 dark:text-amber-300"
        : verdict.tone === "far"
          ? "border-orange-300 bg-orange-50 text-orange-700 dark:border-orange-600 dark:bg-orange-900/30 dark:text-orange-300"
          : "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-600 dark:bg-rose-900/30 dark:text-rose-300";

  const sizeClass = compact
    ? "text-base sm:text-lg font-black px-3 py-2"
    : "text-lg sm:text-2xl font-black px-4 py-3";

  return (
    <animated.div
      style={style}
      className={`rounded-xl border-2 text-center leading-tight tracking-tight shadow-sm ${toneClass} ${sizeClass}`}
      // Key off i18n key so animation replays when message changes
      key={verdict.i18nKey}
    >
      {t(verdict.i18nKey)}
    </animated.div>
  );
}
