export type DailyChallenge = {
  challengeDate: string;
  itemName: string;
  description: string | null;
  imageUrl: string | null;
  unit: string | null;
  targetPrice: number;
};

export type UserIdentity = {
  id: string;
  email: string | null;
  displayName: string | null;
};

export async function getTodayChallenge(
  db: D1Database
): Promise<DailyChallenge | null> {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
  const result = await db
    .prepare(
      `SELECT challenge_date, item_name, description, image_url, unit, target_price
       FROM daily_challenges
       WHERE challenge_date = ?
       ORDER BY id ASC
       LIMIT 1`
    )
    .bind(today)
    .first();

  if (!result) {
    return null;
  }

  return {
    challengeDate: String(result.challenge_date),
    itemName: String(result.item_name),
    description: result.description ? String(result.description) : null,
    imageUrl: result.image_url ? String(result.image_url) : null,
    unit: result.unit ? String(result.unit) : null,
    targetPrice: Number(result.target_price),
  };
}

export function getUserFromAccessHeaders(headers: Headers): UserIdentity | null {
  const token =
    headers.get("cf-access-jwt-assertion") ??
    headers.get("CF-Access-Jwt-Assertion");

  if (!token) {
    return null;
  }

  const payload = decodeJwtPayload(token);
  if (!payload) {
    return null;
  }

  const id =
    payload.sub ||
    payload.user_id ||
    payload.email ||
    payload.upn ||
    "unknown";

  return {
    id: String(id),
    email: payload.email ? String(payload.email) : null,
    displayName:
      payload.name || payload.preferred_username
        ? String(payload.name || payload.preferred_username)
        : null,
  };
}

export async function ensureUser(
  db: D1Database,
  user: UserIdentity
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO users (id, email, display_name)
       VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         email = excluded.email,
         display_name = excluded.display_name`
    )
    .bind(user.id, user.email, user.displayName)
    .run();
}

export async function recordGuess(params: {
  db: D1Database;
  userId: string;
  challengeDate: string;
  guessValue: number;
  attemptIndex: number;
  isCorrect: boolean;
  deltaPct: number;
}): Promise<void> {
  const { db, userId, challengeDate, guessValue, attemptIndex, isCorrect, deltaPct } =
    params;

  await db
    .prepare(
      `INSERT INTO guesses (
        user_id,
        challenge_date,
        guess_value,
        attempt_index,
        is_correct,
        delta_pct
      ) VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(
      userId,
      challengeDate,
      guessValue,
      attemptIndex,
      isCorrect ? 1 : 0,
      deltaPct
    )
    .run();
}

type JwtPayload = Record<string, unknown> & {
  sub?: string;
  email?: string;
  name?: string;
  preferred_username?: string;
  user_id?: string;
  upn?: string;
};

function decodeJwtPayload(token: string): JwtPayload | null {
  const [, payload] = token.split(".");
  if (!payload) {
    return null;
  }

  try {
    const padded = payload.padEnd(Math.ceil(payload.length / 4) * 4, "=");
    const normalized = padded.replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(normalized);
    return JSON.parse(json) as JwtPayload;
  } catch {
    return null;
  }
}
