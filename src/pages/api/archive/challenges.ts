import type { APIContext } from "astro";
import { getSessionUser } from "../../../lib/auth";

export async function GET({ request, locals }: APIContext) {
  const runtime = locals.runtime as { env?: { DB?: D1Database; SESSION_SECRET?: string } } | undefined;
  const db = runtime?.env?.DB;
  if (!db) {
    return new Response(JSON.stringify({ error: "DB unavailable" }), { status: 500 });
  }

  const sessionUser = await getSessionUser(request, runtime?.env);
  if (!sessionUser) {
    return new Response(JSON.stringify({ error: "Login required" }), { status: 401 });
  }

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });

  // Get past challenges with user's play status (one per date, picking the
  // first item by id — matching the daily challenge selection logic)
  const rows = await db.prepare(`
    SELECT
      dc.challenge_date,
      CASE WHEN g.user_id IS NOT NULL THEN 1 ELSE 0 END as played,
      CASE WHEN g.is_correct = 1 THEN 1 ELSE 0 END as won
    FROM daily_challenges dc
    INNER JOIN (
      SELECT challenge_date, MIN(id) as min_id
      FROM daily_challenges
      WHERE challenge_date < ?
      GROUP BY challenge_date
    ) first_per_day ON dc.id = first_per_day.min_id
    LEFT JOIN (
      SELECT user_id, challenge_date, MAX(is_correct) as is_correct
      FROM guesses
      WHERE user_id = ?
      GROUP BY challenge_date
    ) g ON dc.challenge_date = g.challenge_date
    ORDER BY dc.challenge_date DESC
    LIMIT 90
  `).bind(today, sessionUser.id).all();

  return new Response(JSON.stringify(rows.results || []), {
    headers: { "content-type": "application/json" },
  });
}
