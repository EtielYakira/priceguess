import type { APIRoute } from "astro";
import { getSessionUser } from "../../../lib/auth";

export const GET: APIRoute = async ({ request, locals }) => {
  const runtime = locals.runtime as
    | { env?: { SESSION_SECRET?: string; DB?: D1Database } }
    | undefined;

  const sessionUser = await getSessionUser(request, runtime?.env);
  if (!sessionUser) {
    return new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }

  const db = runtime?.env?.DB;
  if (!db) {
    return new Response(JSON.stringify({ error: "no db" }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }

  // Get guess stats
  const guessStats = await db
    .prepare(
      `SELECT
        COUNT(*) as total_guesses,
        SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) as correct_guesses,
        COUNT(DISTINCT challenge_date) as days_played,
        MIN(attempt_index) as best_attempt
       FROM guesses
       WHERE user_id = ? AND is_correct = 1`,
    )
    .bind(sessionUser.id)
    .first();

  const totalGuessRows = await db
    .prepare("SELECT COUNT(*) as cnt FROM guesses WHERE user_id = ?")
    .bind(sessionUser.id)
    .first();

  // Get leaderboard rank
  const rankRow = await db
    .prepare(
      `SELECT COUNT(*) + 1 as rank FROM users
       WHERE rating_points > (SELECT rating_points FROM users WHERE id = ?)
       AND username IS NOT NULL`,
    )
    .bind(sessionUser.id)
    .first();

  return new Response(
    JSON.stringify({
      totalGuesses: Number(totalGuessRows?.cnt ?? 0),
      correctGuesses: Number(guessStats?.correct_guesses ?? 0),
      daysPlayed: Number(guessStats?.days_played ?? 0),
      bestAttempt: guessStats?.best_attempt != null ? Number(guessStats.best_attempt) : null,
      leaderboardRank: Number(rankRow?.rank ?? 0),
    }),
    {
      status: 200,
      headers: { "content-type": "application/json" },
    },
  );
};
