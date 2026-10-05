import type { APIContext } from "astro";
import { getSessionUser } from "../../../lib/auth";

export async function GET({ params, request, locals }: APIContext) {
  const runtime = locals.runtime as { env?: { DB?: D1Database; SESSION_SECRET?: string } } | undefined;
  const db = runtime?.env?.DB;
  if (!db) {
    return new Response(JSON.stringify({ error: "DB unavailable" }), { status: 500 });
  }

  const sessionUser = await getSessionUser(request, runtime?.env);
  if (!sessionUser) {
    return new Response(JSON.stringify({ error: "Login required" }), { status: 401 });
  }

  const { date } = params;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return new Response(JSON.stringify({ error: "Invalid date" }), { status: 400 });
  }

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
  if (date >= today) {
    return new Response(JSON.stringify({ error: "Cannot play future challenges" }), { status: 400 });
  }

  const result = await db.prepare(
    `SELECT challenge_date, item_name, description, image_url, unit, target_price
     FROM daily_challenges
     WHERE challenge_date = ?
     ORDER BY id ASC
     LIMIT 1`
  ).bind(date).first();

  if (!result) {
    return new Response(JSON.stringify({ error: "Challenge not found" }), { status: 404 });
  }

  return new Response(JSON.stringify({
    challengeDate: String(result.challenge_date),
    itemName: String(result.item_name),
    description: result.description ? String(result.description) : null,
    imageUrl: result.image_url ? String(result.image_url) : null,
    unit: result.unit ? String(result.unit) : null,
    targetPrice: Number(result.target_price),
  }), {
    headers: { "content-type": "application/json" },
  });
}
