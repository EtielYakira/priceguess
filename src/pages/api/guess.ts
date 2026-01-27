import type { APIRoute } from "astro";
import { ensureUser, getUserFromAccessHeaders, recordGuess } from "../../lib/challenge";

export const POST: APIRoute = async ({ request, locals }) => {
  const runtime = locals.runtime as { env?: { DB?: D1Database } } | undefined;
  const db = runtime?.env?.DB;

  if (!db) {
    return new Response("Database not configured.", { status: 500 });
  }

  const user = getUserFromAccessHeaders(request.headers);
  if (!user) {
    return new Response("Unauthorized.", { status: 401 });
  }

  const body = (await request.json()) as {
    challengeDate?: string;
    guessValue?: number;
    attemptIndex?: number;
    isCorrect?: boolean;
    deltaPct?: number;
  };

  if (
    !body.challengeDate ||
    !Number.isFinite(body.guessValue) ||
    !Number.isFinite(body.attemptIndex) ||
    typeof body.isCorrect !== "boolean" ||
    !Number.isFinite(body.deltaPct)
  ) {
    return new Response("Invalid payload.", { status: 400 });
  }

  await ensureUser(db, user);
  await recordGuess({
    db,
    userId: user.id,
    challengeDate: body.challengeDate,
    guessValue: Number(body.guessValue),
    attemptIndex: Number(body.attemptIndex),
    isCorrect: body.isCorrect,
    deltaPct: Number(body.deltaPct),
  });

  return new Response(null, { status: 204 });
};
