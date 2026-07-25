# LankaPrice — backend

Real API, database schema, and scraper architecture for the LankaPrice platform.
Pair this with `/lankaprice` (the frontend) — the frontend currently reads from
`js/data.js` (mock data); once this API is deployed, replace that file's
functions with `fetch()` calls to the endpoints below.

## Setup

```bash
npm install
cp .env.example .env        # fill in DATABASE_URL and JWT_SECRET
npm run db:migrate          # creates all tables from src/db/schema.sql
npm start                   # API on :4000
npm run crawl               # starts the hourly scraper cron (separate process)
```

## What's real vs. what you still need to do

**Built and working:**
- Full Postgres schema (`src/db/schema.sql`) — products, listings, price history, stores, users, alerts, reviews, search analytics, branding
- Express API — search, product detail, store profiles, auth (JWT), price alerts (`src/index.js`, `src/routes/*`)
- Product matching engine (`src/services/matchingEngine.js`) — model-number matching, fuzzy title similarity, spec-fingerprint overlap, with a review queue for low-confidence matches
- Scraper framework (`scrapers/BaseScraper.js`) — handles matching, upserts, and price-history logging consistently for every store
- Two worked scraper examples: a Playwright crawler (`scrapers/stores/cameraLkScraper.js`) and an XML/JSON feed reader (`scrapers/stores/xmlFeedScraper.js`)
- Cron orchestrator (`scrapers/run-all.js`) that runs all store scrapers hourly and evaluates price alerts after each sync

**You/a dev need to do before this is live:**
1. **Get real store selectors or feed URLs.** The CSS selectors in `cameraLkScraper.js` and the feed URL in `xmlFeedScraper.js` are placeholders — inspect each real store's site or ask them for a feed/API, and check their `robots.txt` and terms before crawling.
2. **Write the remaining ~32 store scrapers**, following the same two patterns (copy whichever example fits: API/feed vs. crawler).
3. **Deploy**: a Postgres instance (e.g. Supabase/RDS/Neon), the API (e.g. on a VPS or Fly/Render), and the cron worker as a separate long-running process. Anthropic products aren't required for hosting — this is a standard Node/Postgres deploy.
4. **Notifications**: plug a real provider into `evaluateAlerts()` in `src/routes/alerts.js` (e.g. Postmark/SES for email, WhatsApp Business API for the WhatsApp alert feature from the brief).
5. **Point the frontend at the API** instead of `js/data.js`.

## Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/api/products/search?q=&category=&brand=&maxPrice=&sort=` | Search/filter products |
| GET | `/api/products/:slug` | Product detail + listings + price history |
| GET | `/api/stores` | List all stores |
| GET | `/api/stores/:slug` | Store profile + its listings |
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Log in, returns JWT |
| GET/POST/DELETE | `/api/alerts` | Manage price alerts (requires `Authorization: Bearer <token>`) |
