import { t } from "../i18n/t";

type Proximity = "near" | "far";

type OpponentInfo = {
  playerId: string;
  displayName: string;
  isBot: boolean;
  attemptCount: number;
  proximities: Proximity[];
};

export default function OpponentPanel({
  opponent,
  maxAttempts,
}: {
  opponent: OpponentInfo | null;
  maxAttempts: number;
}) {
  if (!opponent) {
    return (
      <section className="flex flex-col items-center justify-center rounded-3xl bg-white/60 dark:bg-slate-800/60 p-8 shadow-xl backdrop-blur-md">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-200 border-t-red-600" />
        <p className="mt-3 text-sm text-slate-400 dark:text-slate-500">{t("game.connecting")}</p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="rounded-3xl bg-white/90 dark:bg-slate-800/90 p-5 shadow-xl backdrop-blur-md">
        <div className="flex flex-col items-center gap-2">
          <span className="text-xs font-bold text-blue-500">
            {opponent.displayName}
            {opponent.isBot && ` (${t("game.bot")})`}
          </span>

          {/* Attempt dots */}
          <div className="flex items-center gap-2" dir="ltr">
            {Array.from({ length: maxAttempts }).map((_, i) => {
              const prox = opponent.proximities[i];
              let dotClass = "bg-slate-200 dark:bg-slate-600";
              if (prox !== undefined) {
                // We don't know if correct on intermediate, only proximity
                dotClass =
                  prox === "near"
                    ? "bg-amber-400 scale-110 shadow-md shadow-amber-200"
                    : "bg-red-400 scale-110 shadow-md shadow-red-200";
              }
              return (
                <span
                  key={i}
                  className={`h-3 w-3 rounded-full transition-all duration-500 ${dotClass}`}
                />
              );
            })}
          </div>
        </div>

        {/* Opponent guess rows - show proximity only, no values */}
        <div className="mt-4 space-y-2">
          {opponent.proximities.map((prox, index) => (
            <div
              key={index}
              className={`flex items-center justify-between rounded-2xl border-2 px-3 py-2 shadow-sm ${
                prox === "near"
                  ? "border-amber-200 bg-amber-50 dark:border-amber-700 dark:bg-amber-900/30"
                  : "border-red-200 bg-red-50 dark:border-red-700 dark:bg-red-900/30"
              }`}
              style={{ animation: "float-in 0.4s cubic-bezier(0.34, 1.56, 0.64, 1) both" }}
            >
              <div className="text-start">
                <p className="text-base font-bold text-slate-400 dark:text-slate-500">???</p>
                <p
                  className={`text-xs font-semibold ${
                    prox === "near" ? "text-amber-600 dark:text-amber-400" : "text-red-600 dark:text-red-400"
                  }`}
                >
                  {prox === "near" ? t("game.close") : t("game.far")}
                </p>
              </div>
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold shadow-md ${
                  prox === "near"
                    ? "bg-amber-400 text-white shadow-amber-200"
                    : "bg-red-500 text-white shadow-red-200"
                }`}
              >
                {index + 1}
              </span>
            </div>
          ))}

          {opponent.proximities.length === 0 && (
            <p className="text-center text-sm text-slate-400 dark:text-slate-500">{t("game.noGuesses")}</p>
          )}
        </div>
      </div>
    </section>
  );
}
