var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// daily-scrape.ts
var UPDATE_CATEGORY_URL = "https://prices.shufersal.co.il/FileObject/UpdateCategory?catID=2&storeId=0&page=";
var RANDOM_PAGES = [1, 2, 3, 4, 5, 6];
var MAX_PAGE_ATTEMPTS = 4;
function getIsraelDate() {
  return (/* @__PURE__ */ new Date()).toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
}
__name(getIsraelDate, "getIsraelDate");
var daily_scrape_default = {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runDailyScrape(env));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/test") {
      try {
        const result = await runDailyScrape(env, true);
        return new Response(JSON.stringify(result, null, 2), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        return new Response(JSON.stringify({ error: message }), {
          status: 500,
          headers: { "content-type": "application/json" }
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
      const result = await runDailyScrape(env);
      return new Response(JSON.stringify(result, null, 2), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      return new Response(JSON.stringify({ error: message }), {
        status: 500,
        headers: { "content-type": "application/json" }
      });
    }
  }
};
async function runDailyScrape(env, dryRun = false) {
  const challengeDate = getIsraelDate();
  console.log(`[scrape] Starting daily scrape for date: ${challengeDate}`);
  const rawItem = await fetchRandomItem();
  console.log(
    `[scrape] Selected item: code=${rawItem.itemCode} name="${rawItem.itemName}" price=${rawItem.price}`
  );
  const enriched = await enrichItem(rawItem.itemCode);
  console.log(`[scrape] Enrichment result:`, enriched);
  const itemName = enriched?.name ?? rawItem.itemName;
  const description = enriched?.description ?? rawItem.description;
  const imageUrl = enriched?.imageUrl ?? null;
  const challenge = {
    challengeDate,
    itemCode: rawItem.itemCode,
    itemName,
    description,
    imageUrl,
    unit: rawItem.unit,
    targetPrice: rawItem.price
  };
  if (dryRun) {
    console.log(`[scrape] Dry run \u2014 skipping DB insert`);
    return challenge;
  }
  console.log(`[scrape] Inserting into DB...`);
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
  ).bind(
    challengeDate,
    rawItem.itemCode,
    itemName,
    description,
    imageUrl,
    rawItem.unit,
    rawItem.price
  ).run();
  console.log(`[scrape] DB insert complete`);
  return challenge;
}
__name(runDailyScrape, "runDailyScrape");
async function fetchRandomItem() {
  let lastError = null;
  for (let attempt = 0; attempt < MAX_PAGE_ATTEMPTS; attempt += 1) {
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
      return items[Math.floor(Math.random() * items.length)];
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      console.log(`[scrape] Attempt ${attempt + 1} failed: ${lastError.message}`);
    }
  }
  throw lastError ?? new Error("Unable to fetch daily item.");
}
__name(fetchRandomItem, "fetchRandomItem");
async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }
  return response.text();
}
__name(fetchText, "fetchText");
function pickRandomGzLink(html) {
  const matches = Array.from(
    html.matchAll(/href=["']([^"']+\.gz[^"']*)["']/gi)
  );
  if (matches.length === 0) {
    return null;
  }
  const { 1: rawLink } = matches[Math.floor(Math.random() * matches.length)] ?? [];
  if (!rawLink) {
    return null;
  }
  const link = decodeHtmlEntities(rawLink);
  if (link.startsWith("http")) {
    return link;
  }
  return new URL(link, "https://prices.shufersal.co.il/").toString();
}
__name(pickRandomGzLink, "pickRandomGzLink");
function decodeHtmlEntities(value) {
  return value.replace(/&amp;/g, "&");
}
__name(decodeHtmlEntities, "decodeHtmlEntities");
async function fetchGzipXml(gzUrl) {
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
__name(fetchGzipXml, "fetchGzipXml");
function decodeXml(buffer) {
  const utf8 = new TextDecoder("utf-8").decode(buffer);
  const encodingMatch = utf8.match(/encoding=["']([^"']+)["']/i);
  const encoding = encodingMatch?.[1]?.toLowerCase() ?? "utf-8";
  if (encoding !== "utf-8") {
    const normalized = normalizeEncoding(encoding);
    try {
      return new TextDecoder(normalized).decode(buffer);
    } catch {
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
__name(decodeXml, "decodeXml");
function normalizeEncoding(encoding) {
  if (encoding.includes("1255")) {
    return "windows-1255";
  }
  if (encoding.includes("iso-8859-8")) {
    return "iso-8859-8";
  }
  return encoding;
}
__name(normalizeEncoding, "normalizeEncoding");
function parseItemsFromXml(xmlText) {
  const items = Array.from(xmlText.matchAll(/<Item>([\s\S]*?)<\/Item>/gi));
  return items.map((match) => {
    const block = match[1];
    if (!block) {
      return null;
    }
    const itemCode = getTagValue(block, "ItemCode");
    const itemName = getTagValue(block, "ItemName") ?? "Unknown";
    const manufacturer = getTagValue(block, "ManufacturerName");
    const unit = getTagValue(block, "UnitOfMeasure") || getTagValue(block, "UnitQty") || getTagValue(block, "Quantity") || getTagValue(block, "QtyInPackage") || null;
    const priceText = getTagValue(block, "ItemPrice");
    const price = priceText ? Number(priceText) : NaN;
    if (!itemCode || Number.isNaN(price)) {
      return null;
    }
    const description = manufacturer ? `${itemName} - ${manufacturer}` : itemName;
    return {
      itemCode,
      itemName,
      description,
      unit,
      price
    };
  }).filter((item) => item !== null);
}
__name(parseItemsFromXml, "parseItemsFromXml");
function getTagValue(block, tagName) {
  const regex = new RegExp(`<${tagName}>([\\s\\S]*?)</${tagName}>`, "i");
  const match = block.match(regex);
  return match?.[1]?.trim() ?? null;
}
__name(getTagValue, "getTagValue");
async function enrichItem(itemCode) {
  try {
    const productUrl = `https://www.shufersal.co.il/online/he/A/A-${itemCode}`;
    console.log(`[enrich] Trying product page: ${productUrl}`);
    const response = await fetch(productUrl, {
      headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        accept: "text/html"
      },
      redirect: "follow"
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
  try {
    const searchUrl = `https://www.shufersal.co.il/online/he/search/results?q=${encodeURIComponent(itemCode)}&limit=1`;
    console.log(`[enrich] Trying search API: ${searchUrl}`);
    const response = await fetch(searchUrl, {
      headers: {
        accept: "application/json",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      }
    });
    if (!response.ok) {
      console.log(`[enrich] Search API returned status ${response.status}`);
      return null;
    }
    const data = await response.json();
    const result = data?.results?.[0];
    if (!result) {
      console.log(`[enrich] Search API returned no results`);
      return null;
    }
    console.log(`[enrich] Search API success: name="${result.name}"`);
    return {
      name: result.name ?? null,
      description: result.description ?? result.longDescription ?? null,
      imageUrl: result.baseProductImageLarge ?? null
    };
  } catch (error) {
    console.log(
      `[enrich] Search API failed: ${error instanceof Error ? error.message : error}`
    );
    return null;
  }
}
__name(enrichItem, "enrichItem");

// ../node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    return Response.json(error, {
      status: 500,
      headers: { "MF-Experimental-Error-Stack": "true" }
    });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-eY2ph3/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = daily_scrape_default;

// ../node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-eY2ph3/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=daily-scrape.js.map
