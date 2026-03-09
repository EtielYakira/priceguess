# PriceGuess Israel

Daily price-guessing game powered by Astro SSR, Cloudflare Pages, and D1. A
Cloudflare Worker cron scrapes Shufersal pricing nightly and writes the daily
challenge into D1.

## Project structure

```text
priceguess-israel/
├── migrations/                # D1 schema
├── workers/                   # CRON scraper worker
├── src/
│   ├── components/
│   ├── lib/
│   └── pages/
└── wrangler.jsonc             # Pages config (D1 binding)
```

## Local development

```bash
npm install
npm run dev
```

## D1 setup

1. Create a D1 database in Cloudflare (name: `priceguess-israel`).
2. Replace `REPLACE_WITH_D1_DATABASE_ID` in:
   - `wrangler.jsonc` (Astro Pages runtime)
   - `workers/wrangler.toml` (CRON worker)
3. Run migrations:
   ```bash
   npx wrangler d1 execute priceguess-israel --file migrations/0001_init.sql
   ```

## CRON worker deployment

```bash
cd workers
npx wrangler deploy -c wrangler.toml
```

The CRON schedule is set to `0 0 * * *` UTC in `workers/wrangler.toml`.

## Manual trigger (optional)

Set a secret token once:

```bash
cd workers
npx wrangler secret put RUN_TOKEN
```

Then call the worker:

```
https://priceguess-daily-scrape.etielyakira.workers.dev/run?token=YOUR_TOKEN
```

## Production runner (local)

For a small local helper that triggers the production worker and updates the
production D1 database, see `priceguess-runner/`.

## Auth (Cloudflare Zero Trust)

Logged-in users are inferred via the `cf-access-jwt-assertion` header. The UI
still works without auth, but guesses are only persisted when the header is
present.

## Cloudflare Pages deployment

Use the root `priceguess-israel/` folder when creating the Pages project. The
SSR runtime uses `wrangler.jsonc` for the `DB` binding.
