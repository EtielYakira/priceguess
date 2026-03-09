import type { APIRoute } from "astro";

export const POST: APIRoute = async ({ locals, url }) => {
  const runtime = locals.runtime as
    | { env?: { GAME_SERVICE?: Fetcher } }
    | undefined;
  const gameService = runtime?.env?.GAME_SERVICE;

  if (!gameService) {
    return new Response(JSON.stringify({ error: "Game service unavailable" }), {
      status: 503,
      headers: { "content-type": "application/json" },
    });
  }

  // Forward the variant query param
  const variant = url.searchParams.get("variant") ?? "classic";
  const resp = await gameService.fetch(
    `https://internal/api/create-room?variant=${variant}`,
    { method: "POST" },
  );

  const data = await resp.json();
  return new Response(JSON.stringify(data), {
    status: resp.status,
    headers: { "content-type": "application/json" },
  });
};
