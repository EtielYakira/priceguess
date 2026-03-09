import { useState } from "react";
import { t } from "../i18n/t";

export default function WaitingRoom({
  roomId,
  roomType,
  isConnecting,
}: {
  roomId: string;
  roomType: "friend" | "random";
  isConnecting: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/1v1/${roomId}`
      : "";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const input = document.createElement("input");
      input.value = shareUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className="w-full max-w-md rounded-3xl bg-white/90 dark:bg-slate-800/90 p-8 text-center shadow-2xl backdrop-blur-md"
      style={{ animation: "float-in 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) both" }}
    >
      {isConnecting ? (
        <>
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-200 border-t-red-600" />
          <p className="mt-4 text-sm font-medium text-slate-500 dark:text-slate-400">{t("game.connecting")}</p>
        </>
      ) : roomType === "friend" ? (
        <>
          <svg
            className="mx-auto h-16 w-16 text-blue-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
          </svg>
          <h2 className="mt-4 text-xl font-bold text-slate-900 dark:text-slate-100">
            {t("multiplayer.sendLinkToFriend")}
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {t("multiplayer.friendWillJoin")}
          </p>

          <div className="mt-6 flex items-center gap-2 rounded-2xl bg-slate-100 dark:bg-slate-700 p-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              className="flex-1 bg-transparent px-2 text-xs text-slate-600 dark:text-slate-400 outline-none"
              dir="ltr"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="shrink-0 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 px-4 py-2 text-xs font-bold text-white shadow-md transition-all hover:shadow-lg active:scale-95"
            >
              {copied ? t("share.copied") : t("game.copy")}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-amber-200 border-t-amber-500" />
          <h2 className="mt-4 text-xl font-bold text-slate-900 dark:text-slate-100">
            {t("multiplayer.searchingOpponent")}
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {t("multiplayer.botFallback")}
          </p>
        </>
      )}

      <a
        href="/1v1"
        className="mt-6 inline-block text-sm font-medium text-blue-600 dark:text-blue-400 transition-colors hover:text-blue-800 dark:hover:text-blue-300"
      >
        &larr; {t("multiplayer.backToModes")}
      </a>
    </div>
  );
}
