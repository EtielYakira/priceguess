import type { APIRoute } from "astro";
import { getSessionUser, getUserProfile } from "../../../lib/auth";

export const GET: APIRoute = async ({ request, locals }) => {
  const runtime = locals.runtime as
    | { env?: { SESSION_SECRET?: string; DB?: D1Database } }
    | undefined;

  const sessionUser = await getSessionUser(request, runtime?.env);
  if (!sessionUser) {
    return new Response(JSON.stringify({ user: null }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }

  const db = runtime?.env?.DB;
  if (!db) {
    return new Response(JSON.stringify({ user: null }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }

  const profile = await getUserProfile(db, sessionUser.id);

  return new Response(
    JSON.stringify({
      user: profile
        ? {
            id: profile.id,
            email: profile.email,
            username: profile.username,
            displayName: profile.displayName,
            picture: profile.picture,
            ratingPoints: profile.ratingPoints,
            tier: profile.tier,
            wins: profile.wins,
            losses: profile.losses,
          }
        : {
            id: sessionUser.id,
            email: sessionUser.email,
            username: "",
            displayName: sessionUser.name,
            picture: sessionUser.picture,
            ratingPoints: 1000,
            tier: "bronze",
            wins: 0,
            losses: 0,
          },
    }),
    {
      status: 200,
      headers: { "content-type": "application/json" },
    },
  );
};
