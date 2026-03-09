import type { APIRoute } from "astro";

const UPDATE_CATEGORY_URL =
  "https://prices.shufersal.co.il/FileObject/UpdateCategory?catID=2&storeId=0&page=";
const RANDOM_PAGES = [1, 2, 3, 4, 5, 6];
const MAX_PAGE_ATTEMPTS = 4;
const ITEMS_PER_SCRAPE = 10;

function getIsraelDate(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
}

export const GET: APIRoute = async ({ locals, url }) => {
  const runtime = locals.runtime as { env?: { DB?: D1Database } } | undefined;
  const db = runtime?.env?.DB;

  if (!db) {
    return new Response(JSON.stringify({ error: "Database not configured." }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }

  const dryRun = url.searchParams.get("dry") === "1";

  try {
    const challengeDate = getIsraelDate();

    const rawItems = await fetchRandomItems(ITEMS_PER_SCRAPE);

    const challenges = [];
    for (const rawItem of rawItems) {
      const enriched = await enrichItem(rawItem.itemCode);
      const itemName = enriched?.name ?? rawItem.itemName;
      const description = enriched?.description ?? rawItem.description;
      const imageUrl = `https://m.pricez.co.il/ProductPictures/200x/${rawItem.itemCode}.jpg`;

      challenges.push({
        challengeDate,
        itemCode: rawItem.itemCode,
        itemName,
        description,
        imageUrl,
        unit: rawItem.unit,
        targetPrice: rawItem.price,
      });
    }

    if (dryRun) {
      return new Response(JSON.stringify({ count: challenges.length, items: challenges }, null, 2), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }

    let inserted = 0;
    for (const c of challenges) {
      try {
        await db
          .prepare(
            `INSERT INTO daily_challenges (
              challenge_date, item_code, item_name, description, image_url, unit, target_price
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(challenge_date, item_code) DO NOTHING`
          )
          .bind(
            c.challengeDate,
            c.itemCode,
            c.itemName,
            c.description,
            c.imageUrl,
            c.unit,
            c.targetPrice
          )
          .run();
        inserted++;
      } catch {
        // skip duplicates or errors
      }
    }

    return new Response(
      JSON.stringify({ message: `Scraped ${inserted} new items.`, date: challengeDate, inserted, total: challenges.length }, null, 2),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }
};

// --- Scraping helpers (mirrors workers/daily-scrape.ts) ---

type RawItem = {
  itemCode: string;
  itemName: string;
  description: string | null;
  unit: string | null;
  price: number;
};

type EnrichedItem = {
  name: string | null;
  description: string | null;
  imageUrl: string | null;
};

async function fetchRandomItems(count: number): Promise<RawItem[]> {
  const seen = new Set<string>();
  const result: RawItem[] = [];

  for (let attempt = 0; attempt < MAX_PAGE_ATTEMPTS * 3 && result.length < count; attempt++) {
    try {
      const page = RANDOM_PAGES[Math.floor(Math.random() * RANDOM_PAGES.length)];
      const html = await fetchText(`${UPDATE_CATEGORY_URL}${page}`);
      const gzUrl = pickRandomGzLink(html);

      if (!gzUrl) throw new Error("No gz links found on update page.");

      const xmlText = await fetchGzipXml(gzUrl);
      const items = parseItemsFromXml(xmlText);

      if (items.length === 0) throw new Error("No priced items found in XML.");

      const shuffled = items.sort(() => Math.random() - 0.5);
      for (const item of shuffled) {
        if (result.length >= count) break;
        if (!seen.has(item.itemCode)) {
          seen.add(item.itemCode);
          result.push(item);
        }
      }
    } catch {
      // continue trying
    }
  }

  if (result.length === 0) {
    throw new Error("Unable to fetch any items.");
  }

  return result;
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch ${url}: ${response.status}`);
  return response.text();
}

function pickRandomGzLink(html: string): string | null {
  const matches = Array.from(html.matchAll(/href=["']([^"']+\.gz[^"']*)["']/gi));
  if (matches.length === 0) return null;

  const rawLink = matches[Math.floor(Math.random() * matches.length)]?.[1];
  if (!rawLink) return null;

  const link = rawLink.replace(/&amp;/g, "&");
  return link.startsWith("http")
    ? link
    : new URL(link, "https://prices.shufersal.co.il/").toString();
}

async function fetchGzipXml(gzUrl: string): Promise<string> {
  const response = await fetch(gzUrl);
  if (!response.ok || !response.body) throw new Error(`Failed to fetch gzip: ${response.status}`);

  const decompressed = response.body.pipeThrough(new DecompressionStream("gzip"));
  const buffer = await new Response(decompressed).arrayBuffer();

  const utf8 = new TextDecoder("utf-8").decode(buffer);
  const encodingMatch = utf8.match(/encoding=["']([^"']+)["']/i);
  const encoding = encodingMatch?.[1]?.toLowerCase() ?? "utf-8";

  if (encoding !== "utf-8") {
    const normalized = encoding.includes("1255")
      ? "windows-1255"
      : encoding.includes("iso-8859-8")
        ? "iso-8859-8"
        : encoding;
    try {
      return new TextDecoder(normalized).decode(buffer);
    } catch {
      /* fall through */
    }
  }

  if (utf8.includes("\uFFFD")) {
    try {
      return new TextDecoder("windows-1255").decode(buffer);
    } catch {
      return utf8;
    }
  }

  return utf8;
}

function parseItemsFromXml(xmlText: string): RawItem[] {
  return Array.from(xmlText.matchAll(/<Item>([\s\S]*?)<\/Item>/gi))
    .map((match) => {
      const block = match[1];
      if (!block) return null;

      const itemCode = tag(block, "ItemCode");
      const itemName = tag(block, "ItemName") ?? "Unknown";
      const manufacturer = tag(block, "ManufacturerName");
      const unit = tag(block, "UnitOfMeasure") || tag(block, "UnitQty") || tag(block, "Quantity") || tag(block, "QtyInPackage") || null;
      const price = Number(tag(block, "ItemPrice"));

      if (!itemCode || Number.isNaN(price)) return null;

      return {
        itemCode,
        itemName,
        description: manufacturer ? `${itemName} - ${manufacturer}` : itemName,
        unit,
        price,
      };
    })
    .filter((item): item is RawItem => item !== null);
}

function tag(block: string, name: string): string | null {
  const m = block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "i"));
  return m?.[1]?.trim() ?? null;
}

async function enrichItem(itemCode: string): Promise<EnrichedItem | null> {
  try {
    const response = await fetch(
      `https://www.shufersal.co.il/online/he/A/A-${itemCode}`,
      {
        headers: {
          "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          accept: "text/html",
        },
        redirect: "follow",
      }
    );

    if (response.ok) {
      const html = await response.text();

      const imageMatch = html.match(
        /(?:og:image|product-image|mainImage)["']\s*content=["']([^"']+)["']|<img[^>]+src=["']([^"']+)["'][^>]*class=["'][^"']*(?:product|main)[^"']*["']/i
      );
      const imageUrl = imageMatch?.[1] ?? imageMatch?.[2] ?? null;

      const titleMatch = html.match(
        /(?:og:title)["']\s*content=["']([^"']+)["']|<h1[^>]*>([^<]+)<\/h1>/i
      );
      const name = titleMatch?.[1] ?? titleMatch?.[2] ?? null;

      const descMatch = html.match(
        /(?:og:description)["']\s*content=["']([^"']+)["']/i
      );
      const description = descMatch?.[1] ?? null;

      if (imageUrl || name) return { name, description, imageUrl };
    }
  } catch {
    /* fall through to search */
  }

  try {
    const response = await fetch(
      `https://www.shufersal.co.il/online/he/search/results?q=${encodeURIComponent(itemCode)}&limit=1`,
      {
        headers: {
          accept: "application/json",
          "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        },
      }
    );

    if (!response.ok) return null;

    const data = (await response.json()) as {
      results?: Array<{
        name?: string;
        description?: string;
        baseProductImageLarge?: string;
        longDescription?: string;
      }>;
    };

    const result = data?.results?.[0];
    if (!result) return null;

    return {
      name: result.name ?? null,
      description: result.description ?? result.longDescription ?? null,
      imageUrl: result.baseProductImageLarge ?? null,
    };
  } catch {
    return null;
  }
}
