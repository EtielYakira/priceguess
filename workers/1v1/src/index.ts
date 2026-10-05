import type { GameVariant } from "./protocol";
import { PICTURE_MATCH_OPTIONS, PICTURE_MATCH_ROUNDS, HIGHER_LOWER_ROUNDS, DRAG_SORT_ITEMS, CART_BUILDER_ITEMS, maxRounds } from "./protocol";

export { GameRoom } from "./game-room";
export { Matchmaker } from "./matchmaker";

export interface Env {
  GAME_ROOM: DurableObjectNamespace;
  MATCHMAKER: DurableObjectNamespace;
  DB: D1Database;
  ALLOWED_ORIGINS: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const corsHeaders = getCorsHeaders(request, env);

    // Handle CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    try {
      // WebSocket upgrade: /ws/:roomId
      if (url.pathname.startsWith("/ws/")) {
        const roomId = url.pathname.slice(4); // strip "/ws/"
        if (!roomId) {
          return jsonResponse({ error: "Missing roomId" }, 400, corsHeaders);
        }
        const id = env.GAME_ROOM.idFromName(roomId);
        const stub = env.GAME_ROOM.get(id);
        return stub.fetch(request);
      }

      // Create a friend room: POST /api/create-room
      if (url.pathname === "/api/create-room" && request.method === "POST") {
        const variant = parseVariant(url.searchParams.get("variant"));
        const roomId = crypto.randomUUID();
        const id = env.GAME_ROOM.idFromName(roomId);
        const stub = env.GAME_ROOM.get(id);

        // Fetch challenges based on variant
        const challenges = await getChallengesForVariant(env.DB, variant);
        if (!challenges || challenges.length === 0) {
          return jsonResponse(
            { error: "No challenges available" },
            503,
            corsHeaders,
          );
        }

        const initResp = await stub.fetch(
          new Request("https://internal/init", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              roomType: "friend",
              gameVariant: variant,
              challenges,
            }),
          }),
        );

        if (!initResp.ok) {
          return jsonResponse(
            { error: "Failed to initialize room" },
            500,
            corsHeaders,
          );
        }

        return jsonResponse({ roomId }, 200, corsHeaders);
      }

      // Matchmaking: POST /api/matchmake (supports ?type=ranked&variant=...)
      if (url.pathname === "/api/matchmake" && request.method === "POST") {
        const matchmakerId = env.MATCHMAKER.idFromName("global");
        const matchmaker = env.MATCHMAKER.get(matchmakerId);

        const roomType = url.searchParams.get("type") === "ranked" ? "ranked" : "random";
        const variant = parseVariant(url.searchParams.get("variant"));

        const resp = await matchmaker.fetch(
          new Request("https://internal/match", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ roomType, gameVariant: variant }),
          }),
        );

        if (!resp.ok) {
          return jsonResponse(
            { error: "Matchmaking failed" },
            500,
            corsHeaders,
          );
        }

        const data = (await resp.json()) as { roomId: string };
        return jsonResponse(data, 200, corsHeaders);
      }

      // Health check / info on root
      if (url.pathname === "/" || url.pathname === "") {
        return jsonResponse(
          {
            service: "priceguess-1v1",
            status: "ok",
            endpoints: [
              "POST /api/create-room",
              "POST /api/matchmake",
              "WS /ws/:roomId",
            ],
          },
          200,
          corsHeaders,
        );
      }

      return jsonResponse({ error: "Not found" }, 404, corsHeaders);
    } catch (err) {
      console.error("Worker error:", err);
      return jsonResponse({ error: "Internal error" }, 500, corsHeaders);
    }
  },
};

// ── Helpers ──

function parseVariant(raw: string | null): GameVariant {
  const valid: GameVariant[] = ["classic", "best_of_3", "best_of_5", "picture_match", "higher_lower", "drag_sort", "cart_builder"];
  if (raw && valid.includes(raw as GameVariant)) return raw as GameVariant;
  return "classic";
}

export async function getRandomChallenge(db: D1Database): Promise<ChallengeData | null> {
  const row = await db
    .prepare(
      `SELECT id, item_name, description, image_url, unit, target_price
       FROM daily_challenges
       ORDER BY RANDOM()
       LIMIT 1`,
    )
    .first();

  if (!row) return null;

  return {
    challengeId: Number(row.id),
    itemName: String(row.item_name),
    description: row.description ? String(row.description) : null,
    imageUrl: row.image_url ? String(row.image_url) : null,
    unit: row.unit ? String(row.unit) : null,
    targetPrice: Number(row.target_price),
  };
}

export async function getRandomChallenges(db: D1Database, count: number): Promise<ChallengeData[]> {
  const rows = await db
    .prepare(
      `SELECT id, item_name, description, image_url, unit, target_price
       FROM daily_challenges
       ORDER BY RANDOM()
       LIMIT ?`,
    )
    .bind(count)
    .all();

  if (!rows.results || rows.results.length === 0) return [];

  return rows.results.map((row) => ({
    challengeId: Number(row.id),
    itemName: String(row.item_name),
    description: row.description ? String(row.description) : null,
    imageUrl: row.image_url ? String(row.image_url) : null,
    unit: row.unit ? String(row.unit) : null,
    targetPrice: Number(row.target_price),
  }));
}

/** Get the right number of challenges for a game variant */
async function getChallengesForVariant(db: D1Database, variant: GameVariant): Promise<ChallengeData[]> {
  switch (variant) {
    case "classic": {
      const c = await getRandomChallenge(db);
      return c ? [c] : [];
    }
    case "best_of_3": {
      // Need up to 3 rounds
      return getRandomChallenges(db, 3);
    }
    case "best_of_5": {
      // Need up to 5 rounds
      return getRandomChallenges(db, 5);
    }
    case "picture_match": {
      // Need PICTURE_MATCH_ROUNDS * PICTURE_MATCH_OPTIONS items (10 rounds × 4 options = 40)
      return getRandomChallenges(db, PICTURE_MATCH_ROUNDS * PICTURE_MATCH_OPTIONS);
    }
    case "higher_lower": {
      // Need 2 items per round × 10 rounds, but items shift (need 11 total: pairs overlap)
      return getRandomChallenges(db, HIGHER_LOWER_ROUNDS + 1);
    }
    case "drag_sort": {
      return getRandomChallenges(db, DRAG_SORT_ITEMS);
    }
    case "cart_builder": {
      return getRandomChallenges(db, CART_BUILDER_ITEMS);
    }
  }
}

export type ChallengeData = {
  challengeId: number;
  itemName: string;
  description: string | null;
  imageUrl: string | null;
  unit: string | null;
  targetPrice: number;
};

function jsonResponse(
  data: unknown,
  status: number,
  headers: Record<string, string>,
) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, "content-type": "application/json" },
  });
}

function getCorsHeaders(
  request: Request,
  env: Env,
): Record<string, string> {
  const origin = request.headers.get("origin") ?? "";
  const allowed = env.ALLOWED_ORIGINS.split(",").map((s) => s.trim());

  // In dev, allow localhost
  const isAllowed =
    allowed.includes(origin) ||
    origin.startsWith("http://localhost") ||
    origin.startsWith("http://127.0.0.1");

  return {
    "access-control-allow-origin": isAllowed ? origin : "",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
  };
}
