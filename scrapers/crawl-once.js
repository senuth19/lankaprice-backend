import { NanotekScraper } from "./stores/nanotekScraper.js";

/**
 * Runs every configured scraper exactly once, then exits.
 * Use this to test/verify scrapers manually (e.g. from Railway's "Console"
 * tab, or your own terminal) before relying on the hourly cron in run-all.js.
 */
const SCRAPERS = [() => new NanotekScraper()];

for (const factory of SCRAPERS) {
  const scraper = factory();
  try {
    await scraper.run();
  } catch (err) {
    console.error(`[crawl-once] ${scraper.storeSlug} failed:`, err.message);
  }
}
console.log("[crawl-once] done.");
process.exit(0);
