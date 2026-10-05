export default function LanguageToggle() {
  const handleToggle = () => {
    const currentLang = document.documentElement.lang === "en" ? "en" : "he";
    const newLang = currentLang === "he" ? "en" : "he";
    document.cookie = `priceguess-lang=${newLang};path=/;max-age=${365 * 24 * 60 * 60};SameSite=Lax`;
    window.location.reload();
  };

  // Show the flag of the language to SWITCH TO
  const isHebrew = typeof document !== "undefined" ? document.documentElement.lang !== "en" : true;

  return (
    <button
      type="button"
      onClick={handleToggle}
      className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/20 text-sm backdrop-blur-md transition-all duration-300 hover:bg-white/30 hover:scale-110 active:scale-95"
      title={isHebrew ? "Switch to English" : "עברית"}
    >
      {isHebrew ? "🇺🇸" : "🇮🇱"}
    </button>
  );
}
