import strings from "./he.json";

/**
 * Tiny i18n lookup. Access Hebrew strings by dot-separated path.
 * Supports {var} interpolation: t("game.lost", { price: "14.90" })
 */
export function t(path: string, vars?: Record<string, string | number>): string {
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
