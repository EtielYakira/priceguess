import { getTierByKey, getTierProgress } from "../lib/tiers";
import { t } from "../i18n/t";

type TierBadgeProps = {
  tier: string;
  ratingPoints: number;
  size?: "sm" | "md" | "lg";
  showProgress?: boolean;
};

export default function TierBadge({
  tier,
  ratingPoints,
  size = "md",
  showProgress = false,
}: TierBadgeProps) {
  const info = getTierByKey(tier);
  const progress = getTierProgress(ratingPoints);

  const sizes = {
    sm: { badge: "h-6 w-6 text-sm", text: "text-xs", gap: "gap-1" },
    md: { badge: "h-8 w-8 text-base", text: "text-sm", gap: "gap-2" },
    lg: { badge: "h-12 w-12 text-2xl", text: "text-base", gap: "gap-3" },
  };

  const s = sizes[size];

  return (
    <div className={`flex items-center ${s.gap}`}>
      <div
        className={`${s.badge} flex items-center justify-center rounded-lg shadow-md`}
        style={{
          background: `linear-gradient(135deg, ${info.gradientFrom}, ${info.gradientTo})`,
        }}
      >
        <span role="img" aria-label={info.nameEn}>
          {info.emoji}
        </span>
      </div>
      <div className="flex flex-col">
        <span className={`${s.text} font-bold ${info.color}`}>
          {info.nameHe}
        </span>
        <span className="text-xs text-slate-400 dark:text-slate-500">{ratingPoints} {t("game.points")}</span>
        {showProgress && info.promotionAt !== Infinity && (
          <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-600">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${progress * 100}%`,
                background: `linear-gradient(90deg, ${info.gradientFrom}, ${info.gradientTo})`,
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
