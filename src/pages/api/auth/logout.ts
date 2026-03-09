import type { APIRoute } from "astro";
import { makeClearSessionCookie } from "../../../lib/auth";

export const GET: APIRoute = async () => {
  return new Response(null, {
    status: 302,
    headers: {
      location: "/",
      "set-cookie": makeClearSessionCookie(),
    },
  });
};
