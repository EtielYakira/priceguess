import type { APIRoute } from "astro";

export type RandomItem = {
  id: number;
  itemName: string;
  description: string | null;
  imageUrl: string | null;
  unit: string | null;
  targetPrice: number;
};

export const GET: APIRoute = async ({ request, locals }) => {
  const runtime = locals.runtime as
    | { env?: { DB?: D1Database } }
    | undefined;
  const db = runtime?.env?.DB;

  if (!db) {
    return new Response(JSON.stringify({ error: "DB not available" }), {
      status: 503,
      headers: { "content-type": "application/json" },
    });
  }

  const url = new URL(request.url);
  const count = Math.min(Math.max(Number(url.searchParams.get("count")) || 20, 1), 50);

  const rows = await db
    .prepare(
      `SELECT id, item_name, description, image_url, unit, target_price
       FROM daily_challenges
       WHERE image_url IS NOT NULL AND image_url != ''
       ORDER BY RANDOM()
       LIMIT ?`
    )
    .bind(count)
    .all();

  if (!rows.results || rows.results.length === 0) {
    return new Response(JSON.stringify({ items: [] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }

  const items: RandomItem[] = rows.results.map((row) => ({
    id: Number(row.id),
    itemName: String(row.item_name),
    description: row.description ? String(row.description) : null,
    imageUrl: row.image_url ? String(row.image_url) : null,
    unit: row.unit ? String(row.unit) : null,
    targetPrice: Number(row.target_price),
  }));

  return new Response(JSON.stringify({ items }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
};
