import type { APIRoute } from "astro";
import {
  exchangeCodeForUser,
  createSessionToken,
  makeSessionCookie,
  upsertGoogleUser,
} from "../../../lib/auth";

export const GET: APIRoute = async ({ request, locals }) => {
  const runtime = locals.runtime as
    | {
        env?: {
          GOOGLE_CLIENT_ID?: string;
          GOOGLE_CLIENT_SECRET?: string;
          SESSION_SECRET?: string;
          DB?: D1Database;
        };
      }
    | undefined;

  const clientId = runtime?.env?.GOOGLE_CLIENT_ID;
  const clientSecret = runtime?.env?.GOOGLE_CLIENT_SECRET;
  const sessionSecret = runtime?.env?.SESSION_SECRET;
  const db = runtime?.env?.DB;

  if (!clientId || !clientSecret || !sessionSecret || !db) {
    return new Response("Auth not configured", { status: 500 });
  }

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  if (!code) {
    return new Response("Missing authorization code", { status: 400 });
  }

  // Verify CSRF state
  const cookieHeader = request.headers.get("cookie") ?? "";
  const stateMatch = cookieHeader.match(/(?:^|;\s*)oauth_state=([^;]+)/);
  const savedState = stateMatch ? stateMatch[1] : null;

  if (!state || !savedState || state !== savedState) {
    return new Response("Invalid state parameter", { status: 400 });
  }

  // Exchange code for user info
  const redirectUri = `${url.origin}/api/auth/callback`;
  const googleUser = await exchangeCodeForUser(
    code,
    clientId,
    clientSecret,
    redirectUri,
  );

  if (!googleUser) {
    return new Response("Failed to authenticate with Google", { status: 400 });
  }

  // Check for anonymous player ID to link
  const anonMatch = cookieHeader.match(
    /(?:^|;\s*)priceguess_anon_id=([^;]+)/,
  );
  const anonPlayerId = anonMatch ? anonMatch[1] : undefined;

  // Upsert user in database
  await upsertGoogleUser(db, googleUser, anonPlayerId);

  // Create session token
  const token = await createSessionToken(
    {
      id: googleUser.sub,
      email: googleUser.email,
      name: googleUser.name,
      picture: googleUser.picture,
    },
    sessionSecret,
  );

  // Redirect to home with session cookie
  // Clear the oauth_state and anon_id cookies
  return new Response(null, {
    status: 302,
    headers: [
      ["location", "/"],
      ["set-cookie", makeSessionCookie(token)],
      [
        "set-cookie",
        "oauth_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0",
      ],
      [
        "set-cookie",
        "priceguess_anon_id=; Path=/; Secure; SameSite=Lax; Max-Age=0",
      ],
    ] as [string, string][],
  });
};
