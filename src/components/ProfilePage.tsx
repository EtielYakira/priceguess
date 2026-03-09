import { useEffect, useState } from "react";
import { t } from "../i18n/t";
import TierBadge from "./TierBadge";

type UserProfile = {
  id: string;
  username: string;
  displayName: string;
  picture: string;
  ratingPoints: number;
  tier: string;
  wins: number;
  losses: number;
};

type ProfileStats = {
  totalGuesses: number;
  correctGuesses: number;
  daysPlayed: number;
  bestAttempt: number | null;
  leaderboardRank: number;
};

export default function ProfilePage({ user }: { user: UserProfile | null }) {
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState("");
  const [editError, setEditError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/auth/profile-stats")
      .then((r) => r.json())
      .then((data) => setStats(data as ProfileStats))
      .catch(() => {});
  }, []);

  if (!user) return null;

  const winRate =
    user.wins + user.losses > 0
      ? Math.round((user.wins / (user.wins + user.losses)) * 100)
      : 0;

  const startEdit = () => {
    setEditValue(user.username || user.displayName || "");
    setEditError("");
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setIsEditing(false);
    setEditError("");
  };

  const handleSave = async () => {
    const trimmed = editValue.trim();
    if (!trimmed) return;

    if (trimmed.length < 3) {
      setEditError(t("profile.minChars"));
      return;
    }
    if (trimmed.length > 20) {
      setEditError(t("profile.maxChars"));
      return;
    }
    if (!/^[A-Za-z0-9]+$/.test(trimmed)) {
      setEditError(t("profile.onlyAlphanumeric"));
      return;
    }

    setSaving(true);
    setEditError("");

    try {
      const resp = await fetch("/api/auth/username", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: trimmed }),
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        setEditError(data.error || t("profile.error"));
        setSaving(false);
        return;
      }
      window.location.reload();
    } catch {
      setEditError(t("profile.networkError"));
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 animate-float-in">
      {/* Profile Card */}
      <div className="rounded-3xl bg-white/90 dark:bg-slate-800/90 p-6 sm:p-8 shadow-xl backdrop-blur-md">
        <div className="flex flex-col items-center gap-4">
          <img
            src={user.picture}
            alt={user.displayName}
            className="h-20 w-20 rounded-full shadow-lg ring-4 ring-blue-100"
            referrerPolicy="no-referrer"
          />

          {isEditing ? (
            <div className="flex flex-col items-center gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={editValue}
                  onChange={(e) => {
                    setEditValue(e.target.value);
                    setEditError("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSave();
                    if (e.key === "Escape") cancelEdit();
                  }}
                  maxLength={20}
                  placeholder={t("profile.usernamePlaceholder")}
                  dir="ltr"
                  className="w-40 rounded-xl border-2 border-slate-200 dark:border-slate-700 px-3 py-2 text-center text-sm text-slate-800 dark:text-slate-200 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-200"
                  autoFocus
                  disabled={saving}
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="rounded-xl bg-gradient-to-r from-green-500 to-green-400 px-4 py-1.5 text-xs font-bold text-white shadow-md hover:from-green-600 hover:to-green-500 disabled:opacity-50"
                >
                  {saving ? t("profile.saving") : t("profile.save")}
                </button>
                <button
                  type="button"
                  onClick={cancelEdit}
                  disabled={saving}
                  className="rounded-xl bg-slate-200 dark:bg-slate-700 px-4 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-50"
                >
                  {t("profile.cancel")}
                </button>
              </div>
              {editError && (
                <span className="text-xs text-red-500">{editError}</span>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1">
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100" dir="ltr">
                  {user.username || user.displayName}
                </h2>
                <button
                  type="button"
                  onClick={startEdit}
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-400 dark:text-slate-500 transition-all hover:bg-slate-200 dark:hover:bg-slate-600 hover:text-slate-600 dark:hover:text-slate-400"
                  title={t("profile.editUsername")}
                >
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                    <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                  </svg>
                </button>
              </div>
              <TierBadge
                tier={user.tier}
                ratingPoints={user.ratingPoints}
                size="lg"
                showProgress
              />
            </div>
          )}
        </div>
      </div>

      {/* 1v1 Stats */}
      <div className="rounded-3xl bg-white/90 dark:bg-slate-800/90 p-6 shadow-xl backdrop-blur-md">
        <h3 className="mb-4 text-base font-bold text-slate-700 dark:text-slate-200">
          ⚔️ {t("profile.stats1v1")}
        </h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label={t("profile.wins")} value={String(user.wins)} color="text-green-600" />
          <StatCard label={t("profile.losses")} value={String(user.losses)} color="text-blue-600" />
          <StatCard
            label={t("profile.winRate")}
            value={`${winRate}%`}
            color={winRate >= 50 ? "text-green-600" : "text-red-600"}
          />
          <StatCard
            label={t("profile.ranking")}
            value={stats?.leaderboardRank ? `#${stats.leaderboardRank}` : "—"}
            color="text-amber-600"
          />
        </div>
      </div>

      {/* Solo Stats */}
      <div className="rounded-3xl bg-white/90 dark:bg-slate-800/90 p-6 shadow-xl backdrop-blur-md">
        <h3 className="mb-4 text-base font-bold text-slate-700 dark:text-slate-200">
          🛒 {t("profile.statsDaily")}
        </h3>
        {stats ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatCard label={t("profile.daysPlayed")} value={String(stats.daysPlayed)} color="text-blue-600" />
            <StatCard label={t("profile.guesses")} value={String(stats.totalGuesses)} color="text-slate-600 dark:text-slate-400" />
            <StatCard
              label={t("profile.correctGuesses")}
              value={String(stats.correctGuesses)}
              color="text-green-600"
            />
          </div>
        ) : (
          <div className="flex items-center justify-center py-4">
            <span className="text-sm text-slate-400 dark:text-slate-500">{t("profile.loading")}</span>
          </div>
        )}
      </div>

      {/* Logout */}
      <a
        href="/api/auth/logout"
        className="mx-auto inline-flex items-center gap-2 rounded-2xl bg-white/90 dark:bg-slate-800/90 px-6 py-3 text-sm font-semibold text-slate-500 dark:text-slate-400 shadow-md backdrop-blur transition-all hover:bg-white dark:hover:bg-slate-800 hover:text-blue-500 hover:shadow-lg"
      >
        {t("auth.logout")}
      </a>
    </div>
  );
}

function StatCard({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-2xl bg-slate-50 dark:bg-slate-700 p-4">
      <span className={`text-2xl font-bold ${color}`}>{value}</span>
      <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>
    </div>
  );
}
