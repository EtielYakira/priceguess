/// <reference types="@cloudflare/workers-types" />

export interface Env {
  DB: D1Database;
  RUN_TOKEN?: string;
}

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

const UPDATE_CATEGORY_URL =
  "https://prices.shufersal.co.il/FileObject/UpdateCategory?catID=2&storeId=0&page=";
const RANDOM_PAGES = [1, 2, 3, 4, 5, 6];
const MAX_PAGE_ATTEMPTS = 4;
const ITEMS_PER_SCRAPE = 10;

function getIsraelDate(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
}

export default {
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runScrape(env));
  },
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);

    if (url.pathname === "/test") {
      try {
        const result = await runScrape(env, true);
        return new Response(JSON.stringify(result, null, 2), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        return new Response(JSON.stringify({ error: message }), {
          status: 500,
          headers: { "content-type": "application/json" },
        });
      }
    }

    if (url.pathname !== "/run") {
      return new Response("Not found.", { status: 404 });
    }

    const token = url.searchParams.get("token");
    if (!env.RUN_TOKEN || token !== env.RUN_TOKEN) {
      return new Response("Unauthorized.", { status: 401 });
    }

    try {
      const result = await runScrape(env);
      return new Response(JSON.stringify(result, null, 2), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      return new Response(JSON.stringify({ error: message }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    }
  },
};

async function runScrape(env: Env, dryRun = false) {
  const challengeDate = getIsraelDate();
  console.log(`[scrape] Starting scrape for date: ${challengeDate}, target: ${ITEMS_PER_SCRAPE} items`);

  const rawItems = await fetchRandomItems(ITEMS_PER_SCRAPE);
  console.log(`[scrape] Collected ${rawItems.length} unique items`);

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
    console.log(`[scrape] Dry run — skipping DB insert`);
    return { count: challenges.length, items: challenges };
  }

  console.log(`[scrape] Inserting ${challenges.length} items into DB...`);
  let inserted = 0;
  for (const c of challenges) {
    try {
      await env.DB.prepare(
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
    } catch (err) {
      console.log(`[scrape] Failed to insert item ${c.itemCode}: ${err instanceof Error ? err.message : err}`);
    }
  }

  console.log(`[scrape] DB insert complete: ${inserted}/${challenges.length} items inserted`);
  return { date: challengeDate, inserted, total: challenges.length, items: challenges };
}

/**
 * Fetch `count` unique random items from Shufersal price XMLs.
 * Tries multiple pages/gz files to collect enough unique items.
 */
async function fetchRandomItems(count: number): Promise<RawItem[]> {
  const seen = new Set<string>();
  const result: RawItem[] = [];

  for (let attempt = 0; attempt < MAX_PAGE_ATTEMPTS * 3 && result.length < count; attempt++) {
    try {
      const page = RANDOM_PAGES[Math.floor(Math.random() * RANDOM_PAGES.length)];
      const updateUrl = `${UPDATE_CATEGORY_URL}${page}`;
      console.log(`[scrape] Attempt ${attempt + 1}: fetching update page ${page}`);

      const html = await fetchText(updateUrl);
      const gzUrl = pickRandomGzLink(html);

      if (!gzUrl) {
        throw new Error("No gz links found on update page.");
      }

      console.log(`[scrape] Found gz link: ${gzUrl}`);
      const xmlText = await fetchGzipXml(gzUrl);
      const items = parseItemsFromXml(xmlText);
      console.log(`[scrape] Parsed ${items.length} items from XML`);

      if (items.length === 0) {
        throw new Error("No priced items found in XML.");
      }

      // Shuffle and pick unique items we haven't seen yet
      const shuffled = items.sort(() => Math.random() - 0.5);
      for (const item of shuffled) {
        if (result.length >= count) break;
        if (!seen.has(item.itemCode)) {
          seen.add(item.itemCode);
          result.push(item);
        }
      }

      console.log(`[scrape] Collected ${result.length}/${count} unique items so far`);
    } catch (error) {
      console.log(
        `[scrape] Attempt ${attempt + 1} failed: ${error instanceof Error ? error.message : error}`
      );
    }
  }

  if (result.length === 0) {
    throw new Error("Unable to fetch any items.");
  }

  return result;
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }
  return response.text();
}

function pickRandomGzLink(html: string): string | null {
  const matches = Array.from(
    html.matchAll(/href=["']([^"']+\.gz[^"']*)["']/gi)
  );
  if (matches.length === 0) {
    return null;
  }

  const { 1: rawLink } =
    matches[Math.floor(Math.random() * matches.length)] ?? [];

  if (!rawLink) {
    return null;
  }

  const link = decodeHtmlEntities(rawLink);

  if (link.startsWith("http")) {
    return link;
  }

  return new URL(link, "https://prices.shufersal.co.il/").toString();
}

function decodeHtmlEntities(value: string): string {
  return value.replace(/&amp;/g, "&");
}

async function fetchGzipXml(gzUrl: string): Promise<string> {
  const response = await fetch(gzUrl);
  if (!response.ok || !response.body) {
    throw new Error(`Failed to fetch gzip file: ${response.status}`);
  }

  const decompressedStream = response.body.pipeThrough(
    new DecompressionStream("gzip")
  );
  const buffer = await new Response(decompressedStream).arrayBuffer();
  return decodeXml(buffer);
}

function decodeXml(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder("utf-8").decode(buffer);
  const encodingMatch = utf8.match(/encoding=["']([^"']+)["']/i);
  const encoding = encodingMatch?.[1]?.toLowerCase() ?? "utf-8";

  if (encoding !== "utf-8") {
    const normalized = normalizeEncoding(encoding);
    try {
      return new TextDecoder(normalized).decode(buffer);
    } catch {
      // Fall through to UTF-8.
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

function normalizeEncoding(encoding: string): string {
  if (encoding.includes("1255")) {
    return "windows-1255";
  }
  if (encoding.includes("iso-8859-8")) {
    return "iso-8859-8";
  }
  return encoding;
}

function parseItemsFromXml(xmlText: string): RawItem[] {
  const items = Array.from(xmlText.matchAll(/<Item>([\s\S]*?)<\/Item>/gi));

  return items
    .map((match) => {
      const block = match[1];
      if (!block) {
        return null;
      }

      const itemCode = getTagValue(block, "ItemCode");
      const itemName = getTagValue(block, "ItemName") ?? "Unknown";
      const manufacturer = getTagValue(block, "ManufacturerName");
      const unit =
        getTagValue(block, "UnitOfMeasure") ||
        getTagValue(block, "UnitQty") ||
        getTagValue(block, "Quantity") ||
        getTagValue(block, "QtyInPackage") ||
        null;
      const priceText = getTagValue(block, "ItemPrice");
      const price = priceText ? Number(priceText) : NaN;

      if (!itemCode || Number.isNaN(price)) {
        return null;
      }

      const description = manufacturer
        ? `${itemName} - ${manufacturer}`
        : itemName;

      return {
        itemCode,
        itemName,
        description,
        unit,
        price,
      };
    })
    .filter((item): item is RawItem => item !== null);
}

function getTagValue(block: string, tagName: string): string | null {
  const regex = new RegExp(`<${tagName}>([\\s\\S]*?)</${tagName}>`, "i");
  const match = block.match(regex);
  return match?.[1]?.trim() ?? null;
}

async function enrichItem(itemCode: string): Promise<EnrichedItem | null> {
  // Try scraping the Shufersal product page directly
  try {
    const productUrl = `https://www.shufersal.co.il/online/he/A/A-${itemCode}`;
    console.log(`[enrich] Trying product page: ${productUrl}`);

    const response = await fetch(productUrl, {
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        accept: "text/html",
      },
      redirect: "follow",
    });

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

      if (imageUrl || name) {
        console.log(
          `[enrich] Product page success: name="${name}" image=${imageUrl ? "found" : "none"}`
        );
        return { name, description, imageUrl };
      }

      console.log(`[enrich] Product page returned HTML but no useful data`);
    } else {
      console.log(`[enrich] Product page returned status ${response.status}`);
    }
  } catch (error) {
    console.log(
      `[enrich] Product page fetch failed: ${error instanceof Error ? error.message : error}`
    );
  }

  // Fallback: try search API
  try {
    const searchUrl = `https://www.shufersal.co.il/online/he/search/results?q=${encodeURIComponent(itemCode)}&limit=1`;
    console.log(`[enrich] Trying search API: ${searchUrl}`);

    const response = await fetch(searchUrl, {
      headers: {
        accept: "application/json",
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
    });

    if (!response.ok) {
      console.log(`[enrich] Search API returned status ${response.status}`);
      return null;
    }

    const data = (await response.json()) as {
      results?: Array<{
        name?: string;
        description?: string;
        baseProductImageLarge?: string;
        longDescription?: string;
      }>;
    };

    const result = data?.results?.[0];

    if (!result) {
      console.log(`[enrich] Search API returned no results`);
      return null;
    }

    console.log(`[enrich] Search API success: name="${result.name}"`);
    return {
      name: result.name ?? null,
      description: result.description ?? result.longDescription ?? null,
      imageUrl: result.baseProductImageLarge ?? null,
    };
  } catch (error) {
    console.log(
      `[enrich] Search API failed: ${error instanceof Error ? error.message : error}`
    );
    return null;
  }
}
