import cron from "node-cron";
import { NanotekScraper } from "./stores/nanotekScraper.js";
import { evaluateAlerts } from "../src/routes/alerts.js";

/**
 * Add one entry here per store. This is intentionally a flat list rather
 * than auto-discovery, so a broken scraper for one store can't silently
 * block the rest — each run() call is wrapped and isolated below.
 *
 * NanotekScraper is the first real, working scraper (see
 * scrapers/stores/nanotekScraper.js). cameraLkScraper.js and
 * xmlFeedScraper.js remain in this folder as templates for the next
 * stores — copy whichever pattern fits (crawler vs. feed) once you've
 * checked the real store's page.
 */
const SCRAPERS = [
  () => new NanotekScraper(),
  // () => new SimplyTekScraper(),
  // () => new CameraLkScraper(),
  // ...add the remaining stores here, following the same pattern
];

async function syncAll() {
  console.log(`[crawl] starting sync — ${new Date().toISOString()}`);
  for (const factory of SCRAPERS) {
    const scraper = factory();
    try {
      await scraper.run();
    } catch (err) {
      console.error(`[crawl] ${scraper.storeSlug} failed:`, err.message);
      // In production: write a row to a `crawl_errors` table so the admin
      // "Data collection" panel can surface it with a status_error pill.
    }
  }
  const triggered = await evaluateAlerts();
  console.log(`[crawl] sync complete — ${triggered} price alerts triggered`);
}

// Run hourly, matching the "updated every hour" promise on the homepage.
cron.schedule("0 * * * *", syncAll);

// Also run once immediately on startup.
syncAll();
