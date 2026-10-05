import he from "./he.json";
import en from "./en.json";

const langs = { he, en } as const;
type Lang = keyof typeof langs;

function getCurrentLang(): Lang {
  if (typeof document !== "undefined") {
    return document.documentElement.lang === "en" ? "en" : "he";
  }
  return "he";
}

/**
 * i18n lookup. Access strings by dot-separated path.
 * Supports {var} interpolation: t("game.lost", { price: "14.90" })
 * Language is determined by <html lang="..."> attribute.
 */
export function t(path: string, vars?: Record<string, string | number>): string {
  const lang = getCurrentLang();
  const strings = langs[lang];
  const keys = path.split(".");
  let value: unknown = strings;
  for (const key of keys) {
    if (value && typeof value === "object" && key in value) {
      value = (value as Record<string, unknown>)[key];
    } else {
      return path; // fallback: return the key itself
    }
  }
  if (typeof value !== "string") return path;
  if (vars) {
    return value.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
  }
  return value;
}
