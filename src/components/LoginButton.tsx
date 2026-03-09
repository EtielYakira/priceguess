import TierBadge from "./TierBadge";
import { t } from "../i18n/t";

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

export default function LoginButton({
  user,
}: {
  user: UserProfile | null;
}) {
  const handleLogin = () => {
    // Sync anonymous player ID to cookie before redirect
    const anonId = localStorage.getItem("priceguess_player_id");
    if (anonId) {
      document.cookie = `priceguess_anon_id=${anonId}; path=/; max-age=300; SameSite=Lax`;
    }
    window.location.href = "/api/auth/login";
  };

  if (!user) {
    return (
      <button
        type="button"
        onClick={handleLogin}
        className="inline-flex items-center gap-2 rounded-xl bg-white/90 dark:bg-slate-800/90 px-3 sm:px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 shadow-md backdrop-blur transition-all duration-300 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:scale-105"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        <span className="hidden sm:inline">{t("auth.login")}</span>
      </button>
    );
  }

  return (
    <a
      href="/profile"
      className="flex items-center gap-1.5 sm:gap-2 rounded-xl bg-white/90 dark:bg-slate-800/90 px-2 sm:px-3 py-1.5 sm:py-2 shadow-md backdrop-blur transition-all duration-300 hover:bg-white dark:hover:bg-slate-800 hover:shadow-lg hover:scale-105"
    >
      <img
        src={user.picture}
        alt={user.displayName}
        className="h-6 w-6 sm:h-8 sm:w-8 rounded-full shadow-sm flex-shrink-0"
        referrerPolicy="no-referrer"
      />
      <div className="flex flex-col min-w-0">
        <span className="text-[10px] sm:text-xs font-bold text-slate-700 dark:text-slate-200 truncate max-w-[60px] sm:max-w-[100px]">
          {user.username || user.displayName}
        </span>
        <TierBadge tier={user.tier} ratingPoints={user.ratingPoints} size="sm" />
      </div>
    </a>
  );
}
