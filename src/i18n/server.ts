import he from "./he.json";
import en from "./en.json";

const langs = { he, en } as const;
type Lang = keyof typeof langs;

export function getLang(request: Request): Lang {
  const cookie = request.headers.get("cookie") || "";
  const match = cookie.match(/priceguess-lang=(he|en)/);
  return (match?.[1] as Lang) || "he";
}

export function getStrings(request: Request) {
  return langs[getLang(request)];
}
