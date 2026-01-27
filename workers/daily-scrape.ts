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
const SEARCH_URL = "https://www.shufersal.co.il/online/he/search/results";
const RANDOM_PAGES = [1, 2, 3, 4, 5, 6];
const MAX_PAGE_ATTEMPTS = 4;

export default {
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runDailyScrape(env));
  },
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);

    if (url.pathname !== "/run") {
      return new Response("Not found.", { status: 404 });
    }

    const token = url.searchParams.get("token");
    if (!env.RUN_TOKEN || token !== env.RUN_TOKEN) {
      return new Response("Unauthorized.", { status: 401 });
    }

    try {
      await runDailyScrape(env);
      return new Response("OK", { status: 200 });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      return new Response(message, { status: 500 });
    }
  },
};

async function runDailyScrape(env: Env) {
  const challengeDate = new Date().toISOString().slice(0, 10);
  const rawItem = await fetchRandomItem();
  const enriched = await enrichItem(rawItem.itemCode);

  const itemName = enriched?.name ?? rawItem.itemName;
  const description = enriched?.description ?? rawItem.description;
  const imageUrl = enriched?.imageUrl ?? null;

  await env.DB.prepare(
    `INSERT INTO daily_challenges (
      challenge_date,
      item_code,
      item_name,
      description,
      image_url,
      unit,
      target_price
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(challenge_date) DO UPDATE SET
      item_code = excluded.item_code,
      item_name = excluded.item_name,
      description = excluded.description,
      image_url = excluded.image_url,
      unit = excluded.unit,
      target_price = excluded.target_price`
  )
    .bind(
      challengeDate,
      rawItem.itemCode,
      itemName,
      description,
      imageUrl,
      rawItem.unit,
      rawItem.price
    )
    .run();
}

async function fetchRandomItem(): Promise<RawItem> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < MAX_PAGE_ATTEMPTS; attempt += 1) {
    try {
      const page = RANDOM_PAGES[Math.floor(Math.random() * RANDOM_PAGES.length)];
      const updateUrl = `${UPDATE_CATEGORY_URL}${page}`;
      const html = await fetchText(updateUrl);
      const gzUrl = pickRandomGzLink(html);

      if (!gzUrl) {
        throw new Error("No gz links found on update page.");
      }

      const xmlText = await fetchGzipXml(gzUrl);
      const items = parseItemsFromXml(xmlText);

      if (items.length === 0) {
        throw new Error("No priced items found in XML.");
      }

      return items[Math.floor(Math.random() * items.length)];
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }

  throw lastError ?? new Error("Unable to fetch daily item.");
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
  const url = `${SEARCH_URL}?q=${encodeURIComponent(itemCode)}&limit=1`;
  const response = await fetch(url, {
    headers: {
      accept: "application/json",
    },
  });

  if (!response.ok) {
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
    return null;
  }

  return {
    name: result.name ?? null,
    description: result.description ?? result.longDescription ?? null,
    imageUrl: result.baseProductImageLarge ?? null,
  };
}
