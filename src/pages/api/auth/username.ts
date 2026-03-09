import type { APIRoute } from "astro";
import { getSessionUser } from "../../../lib/auth";
import { validateUsername, isUsernameTaken } from "../../../lib/usernames";

export const POST: APIRoute = async ({ request, locals }) => {
  const runtime = locals.runtime as
    | { env?: { SESSION_SECRET?: string; DB?: D1Database } }
    | undefined;
  const db = runtime?.env?.DB;
  const sessionUser = await getSessionUser(request, runtime?.env);

  if (!sessionUser || !db) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }

  let body: { username?: string };
  try {
    body = (await request.json()) as { username?: string };
  } catch {
    return new Response(JSON.stringify({ error: "Invalid request body" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  const newUsername = body.username?.trim();
  if (!newUsername) {
    return new Response(JSON.stringify({ error: "שם משתמש נדרש" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  const validation = validateUsername(newUsername);
  if (!validation.valid) {
    return new Response(JSON.stringify({ error: validation.reason }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  // Check if this is the user's current username (case-insensitive)
  const current = await db
    .prepare("SELECT username FROM users WHERE id = ?")
    .bind(sessionUser.id)
    .first();
  if (
    current?.username &&
    String(current.username).toLowerCase() === newUsername.toLowerCase()
  ) {
    return new Response(
      JSON.stringify({ success: true, username: String(current.username) }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }

  if (await isUsernameTaken(db, newUsername)) {
    return new Response(
      JSON.stringify({ error: "שם המשתמש כבר תפוס" }),
      { status: 409, headers: { "content-type": "application/json" } },
    );
  }

  await db
    .prepare("UPDATE users SET username = ? WHERE id = ?")
    .bind(newUsername, sessionUser.id)
    .run();

  return new Response(
    JSON.stringify({ success: true, username: newUsername }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
};
