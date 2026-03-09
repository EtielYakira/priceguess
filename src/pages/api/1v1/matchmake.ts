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

  // Forward the type and variant query params
  const type = url.searchParams.get("type") ?? "";
  const variant = url.searchParams.get("variant") ?? "classic";

  const params = new URLSearchParams();
  if (type === "ranked") params.set("type", "ranked");
  params.set("variant", variant);

  const resp = await gameService.fetch(
    `https://internal/api/matchmake?${params.toString()}`,
    { method: "POST" },
  );

  const data = await resp.json();
  return new Response(JSON.stringify(data), {
    status: resp.status,
    headers: { "content-type": "application/json" },
  });
};
