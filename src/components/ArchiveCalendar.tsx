import { useEffect, useState } from "react";
import GuessGame from "./GuessGame";
import { t } from "../i18n/t";

type ArchiveEntry = {
  challenge_date: string;
  played: number;
  won: number;
};

type ChallengeData = {
  challengeDate: string;
  itemName: string;
  description: string | null;
  imageUrl: string | null;
  unit: string | null;
  targetPrice: number;
};

export default function ArchiveCalendar() {
  const [entries, setEntries] = useState<ArchiveEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedChallenge, setSelectedChallenge] = useState<ChallengeData | null>(null);
  const [loadingChallenge, setLoadingChallenge] = useState(false);

  useEffect(() => {
    fetch("/api/archive/challenges")
      .then((r) => r.json())
      .then((data) => {
        setEntries(data as ArchiveEntry[]);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const handleSelectDate = async (date: string) => {
    setLoadingChallenge(true);
    setSelectedChallenge(null);
    try {
      const resp = await fetch(`/api/archive/${date}`);
      if (resp.ok) {
        const data = (await resp.json()) as ChallengeData;
        setSelectedChallenge(data);
      }
    } catch { /* ignore */ }
    setLoadingChallenge(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-200 border-t-red-600" />
      </div>
    );
  }

  if (selectedChallenge) {
    return (
      <div className="flex flex-col gap-4">
        <button
          type="button"
          onClick={() => setSelectedChallenge(null)}
          className="self-start rounded-xl bg-white/90 dark:bg-slate-800/90 px-4 py-2 text-sm font-semibold text-blue-600 dark:text-blue-400 shadow-md backdrop-blur transition-all hover:bg-white hover:shadow-lg hover:scale-105"
        >
          {t("archive.backToArchive")}
        </button>
        <p className="text-center text-xs text-slate-400 dark:text-slate-500">
          {t("archive.archiveLabel")} {selectedChallenge.challengeDate}
        </p>
        <GuessGame
          key={selectedChallenge.challengeDate}
          itemName={selectedChallenge.itemName}
          description={selectedChallenge.description}
          imageUrl={selectedChallenge.imageUrl}
          unit={selectedChallenge.unit}
          targetPrice={selectedChallenge.targetPrice}
          challengeDate={`archive_${selectedChallenge.challengeDate}`}
          isLoggedIn={true}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {entries.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-blue-200 dark:border-blue-800 bg-white/80 dark:bg-slate-800/80 p-10 text-center shadow-lg backdrop-blur-md">
          <p className="text-base font-medium text-slate-600 dark:text-slate-300">{t("archive.noOldChallenges")}</p>
          <p className="mt-1 text-sm text-slate-400">{t("archive.comeBackTomorrow")}</p>
        </div>
      ) : (
        entries.map((entry) => {
          const dateObj = new Date(entry.challenge_date + "T00:00:00");
          const dayName = dateObj.toLocaleDateString("he-IL", { weekday: "short" });
          const dateStr = dateObj.toLocaleDateString("he-IL", { day: "numeric", month: "short" });

          // Check localStorage for archive play status (includes won/lost)
          let locallyPlayed = false;
          let locallyWon = false;
          try {
            const saved = localStorage.getItem(`priceguess_daily_archive_${entry.challenge_date}`);
            if (saved) {
              const data = JSON.parse(saved) as { status?: string };
              if (data.status === "won" || data.status === "lost") {
                locallyPlayed = true;
                locallyWon = data.status === "won";
              }
            }
          } catch { /* ignore */ }

          const played = entry.played === 1 || locallyPlayed;
          const won = entry.won === 1 || locallyWon;

          return (
            <button
              key={entry.challenge_date}
              type="button"
              onClick={() => handleSelectDate(entry.challenge_date)}
              className={`flex items-center gap-4 rounded-2xl px-4 py-3 text-start shadow-md backdrop-blur transition-all duration-200 hover:shadow-lg hover:scale-[1.01] active:scale-[0.99] ${
                played
                  ? won
                    ? "bg-emerald-50/90 dark:bg-emerald-900/30 border-2 border-emerald-200 dark:border-emerald-800"
                    : "bg-amber-50/90 dark:bg-amber-900/30 border-2 border-amber-200 dark:border-amber-800"
                  : "bg-white/90 dark:bg-slate-800/90 border-2 border-slate-200 dark:border-slate-700"
              }`}
            >
              <div className="flex flex-col items-center">
                <span className="text-xs text-slate-400 dark:text-slate-500">{dayName}</span>
                <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{dateStr}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className={`text-xs font-semibold ${
                  played
                    ? won
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-amber-600 dark:text-amber-400"
                    : "text-slate-400 dark:text-slate-500"
                }`}>
                  {played ? (won ? t("archive.won") : t("archive.lost")) : t("archive.notPlayed")}
                </p>
              </div>
              <span className="text-xl">
                {played ? (won ? "🟢" : "🟡") : "⚪"}
              </span>
            </button>
          );
        })
      )}

      {loadingChallenge && (
        <div className="flex items-center justify-center py-6">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-200 border-t-red-600" />
        </div>
      )}
    </div>
  );
}
