import { useState } from "react";
import { t } from "../i18n/t";
import {
  generateResultCardBlob,
  type ShareAttempt,
} from "../lib/share-image";

type Props = {
  itemName: string;
  unit: string | null;
  imageUrl: string | null;
  targetPrice: number;
  attempts: ShareAttempt[];
  status: "won" | "lost";
  challengeDate: string;
  verdictText: string;
  shareText: string;
};

type Phase = "idle" | "busy" | "done";

/**
 * Generates a portrait 1080x1920 PNG card and either shares it via
 * navigator.share({ files }) or triggers a download. Meant for Stories,
 * TikTok, Reels uploads.
 */
export default function ImageShareButton(props: Props) {
  const [phase, setPhase] = useState<Phase>("idle");

  const handleClick = async () => {
    if (phase === "busy") return;
    setPhase("busy");
    try {
      const lang =
        typeof document !== "undefined" && document.documentElement.lang === "en"
          ? "en"
          : "he";
      const blob = await generateResultCardBlob(
        {
          itemName: props.itemName,
          unit: props.unit,
          imageUrl: props.imageUrl,
          targetPrice: props.targetPrice,
          attempts: props.attempts,
          status: props.status,
          challengeDate: props.challengeDate,
          verdictText: props.verdictText,
        },
        lang,
      );

      const file = new File([blob], "priceguess-result.png", {
        type: "image/png",
      });

      const canShareFiles =
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] });

      if (canShareFiles) {
        try {
          await navigator.share({ files: [file], text: props.shareText });
          setPhase("idle");
          return;
        } catch {
          /* user cancelled — fall through to download */
        }
      }

      // Fallback: download + copy text to clipboard.
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "priceguess-result.png";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      if (navigator.clipboard) {
        try {
          await navigator.clipboard.writeText(props.shareText);
        } catch {
          /* clipboard denied — silent */
        }
      }
      setPhase("done");
      setTimeout(() => setPhase("idle"), 2500);
    } catch (err) {
      console.error("share image failed", err);
      setPhase("idle");
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={phase === "busy"}
      className="inline-flex items-center gap-2 rounded-2xl bg-rose-500 px-5 py-2.5 text-sm font-bold text-white shadow-md transition-all duration-300 hover:scale-105 hover:shadow-lg active:scale-95 disabled:cursor-wait disabled:opacity-80"
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <polyline points="21 15 16 10 5 21" />
      </svg>
      {phase === "busy"
        ? t("share.generating")
        : phase === "done"
          ? t("share.downloaded")
          : t("share.asImage")}
    </button>
  );
}
