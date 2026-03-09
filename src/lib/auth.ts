// ── Google OAuth + JWT Session Helpers ──
// Manual OAuth2 flow for Cloudflare Workers (zero dependencies)

import { generateUsername } from "./usernames";

export type SessionUser = {
  id: string; // users table PK (Google sub)
  email: string;
  name: string;
  picture: string;
};

const COOKIE_NAME = "priceguess_session";
const SESSION_DURATION_S = 30 * 24 * 60 * 60; // 30 days

// ── JWT Helpers (HS256 using crypto.subtle) ──

async function getSigningKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function base64urlEncode(data: Uint8Array): string {
  let str = "";
  for (const b of data) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64urlDecode(s: string): Uint8Array {
  const padded = s.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function createSessionToken(
  user: SessionUser,
  secret: string,
): Promise<string> {
  const enc = new TextEncoder();
  const header = base64urlEncode(
    enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })),
  );
  const payload = base64urlEncode(
    enc.encode(
      JSON.stringify({
        sub: user.id,
        email: user.email,
        name: user.name,
        picture: user.picture,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + SESSION_DURATION_S,
      }),
    ),
  );

  const key = await getSigningKey(secret);
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    enc.encode(`${header}.${payload}`),
  );

  return `${header}.${payload}.${base64urlEncode(new Uint8Array(sig))}`;
}

export async function verifySessionToken(
  token: string,
  secret: string,
): Promise<SessionUser | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const [header, payload, signature] = parts;
    const enc = new TextEncoder();
    const key = await getSigningKey(secret);

    const isValid = await crypto.subtle.verify(
      "HMAC",
      key,
      base64urlDecode(signature),
      enc.encode(`${header}.${payload}`),
    );

    if (!isValid) return null;

    const data = JSON.parse(
      new TextDecoder().decode(base64urlDecode(payload)),
    ) as Record<string, unknown>;

    // Check expiry
    if (typeof data.exp === "number" && data.exp < Date.now() / 1000) {
      return null;
    }

    return {
      id: String(data.sub),
      email: String(data.email),
      name: String(data.name),
      picture: String(data.picture),
    };
  } catch {
    return null;
  }
}

// ── Cookie Helpers ──

export function getSessionCookie(request: Request): string | null {
  const cookieHeader = request.headers.get("cookie") ?? "";
  const match = cookieHeader.match(
    new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`),
  );
  return match ? match[1] : null;
}

export function makeSessionCookie(token: string): string {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DURATION_S}`;
}

export function makeClearSessionCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

// ── High-level Helper ──

export async function getSessionUser(
  request: Request,
  env: { SESSION_SECRET?: string } | undefined,
): Promise<SessionUser | null> {
  const secret = env?.SESSION_SECRET;
  if (!secret) return null;

  const token = getSessionCookie(request);
  if (!token) return null;

  return verifySessionToken(token, secret);
}

// ── Google OAuth Helpers ──

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

export function getGoogleAuthUrl(
  clientId: string,
  redirectUri: string,
  state: string,
): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    access_type: "online",
    prompt: "select_account",
  });
  return `${GOOGLE_AUTH_URL}?${params}`;
}

export async function exchangeCodeForUser(
  code: string,
  clientId: string,
  clientSecret: string,
  redirectUri: string,
): Promise<{ sub: string; email: string; name: string; picture: string } | null> {
  const resp = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!resp.ok) return null;

  const data = (await resp.json()) as { id_token?: string };
  if (!data.id_token) return null;

  // Decode the id_token JWT payload (we trust Google's signature)
  const [, payloadB64] = data.id_token.split(".");
  if (!payloadB64) return null;

  try {
    const padded = payloadB64.replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(padded);
    const payload = JSON.parse(json) as Record<string, unknown>;

    return {
      sub: String(payload.sub),
      email: String(payload.email ?? ""),
      name: String(payload.name ?? ""),
      picture: String(payload.picture ?? ""),
    };
  } catch {
    return null;
  }
}

// ── DB Helpers ──

export async function upsertGoogleUser(
  db: D1Database,
  user: { sub: string; email: string; name: string; picture: string },
  anonPlayerId?: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO users (id, email, display_name, google_sub, picture_url, anon_player_id)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         email = excluded.email,
         display_name = excluded.display_name,
         google_sub = excluded.google_sub,
         picture_url = excluded.picture_url,
         anon_player_id = COALESCE(excluded.anon_player_id, users.anon_player_id)`,
    )
    .bind(user.sub, user.email, user.name, user.sub, user.picture, anonPlayerId ?? null)
    .run();

  // Auto-generate username if the user doesn't have one yet
  const existing = await db
    .prepare("SELECT username FROM users WHERE id = ?")
    .bind(user.sub)
    .first();
  if (!existing?.username) {
    const username = await generateUsername(db);
    await db
      .prepare("UPDATE users SET username = ? WHERE id = ?")
      .bind(username, user.sub)
      .run();
  }
}

export async function getUserProfile(
  db: D1Database,
  userId: string,
): Promise<{
  id: string;
  email: string;
  username: string;
  displayName: string;
  picture: string;
  ratingPoints: number;
  tier: string;
  wins: number;
  losses: number;
} | null> {
  const row = await db
    .prepare(
      `SELECT id, email, display_name, username, picture_url, rating_points, tier, wins, losses
       FROM users WHERE id = ?`,
    )
    .bind(userId)
    .first();

  if (!row) return null;

  const username = String(row.username ?? "");

  return {
    id: String(row.id),
    email: String(row.email ?? ""),
    username,
    displayName: username || String(row.display_name ?? ""),
    picture: String(row.picture_url ?? ""),
    ratingPoints: Number(row.rating_points ?? 1000),
    tier: String(row.tier ?? "bronze"),
    wins: Number(row.wins ?? 0),
    losses: Number(row.losses ?? 0),
  };
}
