import { setAnimationsEnabled, useAnimationsEnabled } from "../lib/animation-settings";
import { t } from "../i18n/t";

/**
 * Header toggle — enable/disable all decorative animations site-wide.
 * Mirrors ThemeToggle's styling.
 */
export default function AnimationToggle() {
  const enabled = useAnimationsEnabled();

  const toggle = () => setAnimationsEnabled(!enabled);

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={!enabled}
      className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 text-white backdrop-blur transition-all duration-300 hover:bg-white/30 hover:scale-110 active:scale-95"
      aria-label={enabled ? t("settings.animationsOff") : t("settings.animationsOn")}
      title={enabled ? t("settings.animationsOn") : t("settings.animationsOff")}
    >
      {enabled ? (
        // Sparkles (animations on)
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z" />
          <path d="M18 15l.8 1.9 1.9.8-1.9.8L18 20.4l-.8-1.9-1.9-.8 1.9-.8z" />
          <path d="M5 3l.6 1.4L7 5l-1.4.6L5 7l-.6-1.4L3 5l1.4-.6z" />
        </svg>
      ) : (
        // Sparkles crossed out (animations off)
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z" opacity="0.5" />
          <line x1="3" y1="21" x2="21" y2="3" />
        </svg>
      )}
    </button>
  );
}
