import { chromium } from "playwright";
import { pool } from "../src/db/pool.js";
import { matchListing, createCanonicalProduct } from "../src/services/matchingEngine.js";

/**
 * Extend this class per store. Each store has a different DOM/feed shape,
 * so `fetchListings()` is the only method you need to implement — return
 * an array of { rawTitle, brand, price, stockStatus, warranty, productUrl,
 * imageUrl, spec }. Everything else (matching, price history, upserts)
 * is handled here so it's consistent across all 30+ stores.
 */
export class BaseScraper {
  constructor({ storeSlug, categoryId }) {
    this.storeSlug = storeSlug;
    this.categoryId = categoryId;
  }

  // Override in subclasses. Must return raw listing objects (see class docstring).
  async fetchListings() {
    throw new Error("fetchListings() must be implemented by the store-specific scraper");
  }

  async run() {
    const { rows } = await pool.query(`SELECT id FROM stores WHERE slug = $1`, [this.storeSlug]);
    if (!rows.length) throw new Error(`Unknown store slug: ${this.storeSlug}`);
    const storeId = rows[0].id;

    const listings = await this.fetchListings();
    let matched = 0, created = 0, reviewed = 0;

    for (const item of listings) {
      const match = await matchListing({
        rawTitle: item.rawTitle,
        brand: item.brand,
        spec: item.spec,
        category_id: this.categoryId,
      });

      let productId = match.productId;
      if (match.isNew) {
        productId = await createCanonicalProduct({
          rawTitle: item.rawTitle,
          brand: item.brand,
          spec: item.spec,
          category_id: this.categoryId,
          image_url: item.imageUrl,
        });
        created++;
      } else if (match.needsReview) {
        reviewed++;
      } else {
        matched++;
      }

      const { rows: existing } = await pool.query(
        `SELECT id, price FROM listings WHERE store_id = $1 AND product_url = $2`,
        [storeId, item.productUrl]
      );

      let listingId;
      if (existing.length) {
        listingId = existing[0].id;
        if (Number(existing[0].price) !== Number(item.price)) {
          await pool.query(
            `UPDATE listings SET price=$1, stock_status=$2, warranty=$3, scraped_at=now(), match_confidence=$4 WHERE id=$5`,
            [item.price, item.stockStatus, item.warranty, match.confidence, listingId]
          );
        }
      } else {
        const { rows: inserted } = await pool.query(
          `INSERT INTO listings (product_id, store_id, store_product_name, price, stock_status, warranty, product_url, image_url, match_confidence)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
          [productId, storeId, item.rawTitle, item.price, item.stockStatus, item.warranty, item.productUrl, item.imageUrl, match.confidence]
        );
        listingId = inserted[0].id;
      }

      await pool.query(`INSERT INTO price_history (listing_id, price) VALUES ($1,$2)`, [listingId, item.price]);
    }

    console.log(`[${this.storeSlug}] synced ${listings.length} listings — matched ${matched}, created ${created}, needs review ${reviewed}`);
  }

  // Shared Playwright helper for stores without a public API/feed.
  async withBrowserPage(callback) {
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    try {
      return await callback(page);
    } finally {
      await browser.close();
    }
  }
}
