// ── Supermarket-Themed Tier System ──

export type TierKey =
  | "wood"
  | "bronze"
  | "silver"
  | "gold"
  | "diamond"
  | "master"
  | "challenger";

export interface TierInfo {
  key: TierKey;
  nameEn: string;
  nameHe: string;
  titleHe: string;
  emoji: string;
  floor: number;
  promotionAt: number; // points needed to promote to NEXT tier (Infinity for top)
  color: string; // tailwind text color
  bgColor: string; // tailwind bg color
  gradientFrom: string;
  gradientTo: string;
}

export const TIERS: TierInfo[] = [
  {
    key: "wood",
    nameEn: "Shelf Stocker",
    nameHe: "סדרן מדפים",
    titleHe: "עץ",
    emoji: "🪵",
    floor: 0,
    promotionAt: 1000,
    color: "text-amber-800",
    bgColor: "bg-amber-100",
    gradientFrom: "#92400e",
    gradientTo: "#b45309",
  },
  {
    key: "bronze",
    nameEn: "Cart Wrangler",
    nameHe: "אספן עגלות",
    titleHe: "ברונזה",
    emoji: "🛒",
    floor: 1000,
    promotionAt: 1250,
    color: "text-orange-700",
    bgColor: "bg-orange-100",
    gradientFrom: "#c2410c",
    gradientTo: "#ea580c",
  },
  {
    key: "silver",
    nameEn: "Cashier Star",
    nameHe: "כוכב/ת קופה",
    titleHe: "כסף",
    emoji: "⭐",
    floor: 1250,
    promotionAt: 1500,
    color: "text-slate-500",
    bgColor: "bg-slate-100",
    gradientFrom: "#475569",
    gradientTo: "#94a3b8",
  },
  {
    key: "gold",
    nameEn: "Shift Lead",
    nameHe: "אחראי/ת משמרת",
    titleHe: "זהב",
    emoji: "🔑",
    floor: 1500,
    promotionAt: 1750,
    color: "text-yellow-600",
    bgColor: "bg-yellow-100",
    gradientFrom: "#ca8a04",
    gradientTo: "#eab308",
  },
  {
    key: "diamond",
    nameEn: "Store Manager",
    nameHe: "מנהל/ת סניף",
    titleHe: "יהלום",
    emoji: "💎",
    floor: 1750,
    promotionAt: 2000,
    color: "text-cyan-600",
    bgColor: "bg-cyan-100",
    gradientFrom: "#0891b2",
    gradientTo: "#22d3ee",
  },
  {
    key: "master",
    nameEn: "Regional Director",
    nameHe: "מנהל/ת אזור",
    titleHe: "מאסטר",
    emoji: "🏢",
    floor: 2000,
    promotionAt: 2250,
    color: "text-purple-600",
    bgColor: "bg-purple-100",
    gradientFrom: "#7c3aed",
    gradientTo: "#a78bfa",
  },
  {
    key: "challenger",
    nameEn: "CEO",
    nameHe: "מנכ\"ל",
    titleHe: "אלוף",
    emoji: "👑",
    floor: 2250,
    promotionAt: Infinity,
    color: "text-blue-600",
    bgColor: "bg-blue-100",
    gradientFrom: "#2563eb",
    gradientTo: "#f59e0b",
  },
];

export function getTierByKey(key: string): TierInfo {
  return TIERS.find((t) => t.key === key) ?? TIERS[1]; // default bronze
}

export function getTierForRating(points: number): TierInfo {
  // Walk tiers in reverse to find the highest matching tier
  for (let i = TIERS.length - 1; i >= 0; i--) {
    if (points >= TIERS[i].floor) return TIERS[i];
  }
  return TIERS[0];
}

// ── ELO Rating Calculation ──

const K = 32;
const BOT_RATING = 1000;
const BOT_WIN_POINTS = 10;

export function calculateRatingChange(params: {
  myRating: number;
  myTier: TierKey;
  opponentRating: number;
  opponentIsBot: boolean;
  didWin: boolean;
}): {
  delta: number;
  newRating: number;
  newTier: TierKey;
  promoted: boolean;
  demoted: boolean;
} {
  const { myRating, myTier, opponentRating, opponentIsBot, didWin } = params;

  let delta: number;

  if (opponentIsBot) {
    // Flat points for bot games
    delta = didWin ? BOT_WIN_POINTS : -BOT_WIN_POINTS;
  } else {
    // Standard ELO
    const expectedScore =
      1 / (1 + Math.pow(10, (opponentRating - myRating) / 400));
    const actualScore = didWin ? 1 : 0;
    delta = Math.round(K * (actualScore - expectedScore));
  }

  // Apply floor protection
  const currentTier = getTierByKey(myTier);
  const newRating = Math.max(currentTier.floor, myRating + delta);
  const newTierInfo = getTierForRating(newRating);

  return {
    delta: newRating - myRating,
    newRating,
    newTier: newTierInfo.key,
    promoted: TIERS.indexOf(newTierInfo) > TIERS.indexOf(currentTier),
    demoted: TIERS.indexOf(newTierInfo) < TIERS.indexOf(currentTier),
  };
}

// Progress within current tier (0 to 1)
export function getTierProgress(points: number): number {
  const tier = getTierForRating(points);
  if (tier.promotionAt === Infinity) return 1;
  const range = tier.promotionAt - tier.floor;
  if (range <= 0) return 1;
  return Math.min(1, Math.max(0, (points - tier.floor) / range));
}
