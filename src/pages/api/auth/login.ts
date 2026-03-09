import type { APIRoute } from "astro";
import { getGoogleAuthUrl } from "../../../lib/auth";

export const GET: APIRoute = async ({ request, locals }) => {
  const runtime = locals.runtime as
    | { env?: { GOOGLE_CLIENT_ID?: string } }
    | undefined;

  const clientId = runtime?.env?.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return new Response("Google OAuth not configured", { status: 500 });
  }

  const url = new URL(request.url);
  const redirectUri = `${url.origin}/api/auth/callback`;

  // Generate CSRF state token
  const state = crypto.randomUUID();

  const googleUrl = getGoogleAuthUrl(clientId, redirectUri, state);

  // Set state cookie for CSRF verification
  return new Response(null, {
    status: 302,
    headers: {
      location: googleUrl,
      "set-cookie": `oauth_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
    },
  });
};
