import { BaseScraper } from "../BaseScraper.js";
import * as cheerio from "cheerio";

/**
 * Example FEED-based scraper — for stores that publish a product XML/CSV
 * feed (common for Woocommerce/Shopify-driven stores, or ones that support
 * Google Merchant Center feeds). This is strongly preferred over crawling
 * when a store offers it: it's faster, more reliable, and store-sanctioned.
 *
 * Point FEED_URL at the real feed and adjust the field mapping below to
 * match its schema.
 */
export class NanotekFeedScraper extends BaseScraper {
  constructor() {
    super({ storeSlug: "nanotek", categoryId: null });
    this.feedUrl = "https://nanotek.lk/feed/products.xml"; // replace with the real feed URL
  }

  async fetchListings() {
    const res = await fetch(this.feedUrl);
    const xml = await res.text();
    const $ = cheerio.load(xml, { xmlMode: true });

    const listings = [];
    $("item").each((_, el) => {
      const node = $(el);
      const rawTitle = node.find("title").text().trim();
      const price = parseFloat(node.find("price").text().replace(/[^0-9.]/g, ""));
      if (!rawTitle || !price) return;

      listings.push({
        rawTitle,
        brand: node.find("brand").text().trim() || rawTitle.split(" ")[0],
        price,
        stockStatus: node.find("availability").text().includes("in stock") ? "in_stock" : "out_of_stock",
        warranty: node.find("warranty").text().trim() || null,
        productUrl: node.find("link").text().trim(),
        imageUrl: node.find("image_link").text().trim(),
        spec: {
          model: node.find("model_number").text().trim(),
          ram: node.find("g:ram").text().trim(),
          processor: node.find("g:processor").text().trim(),
        },
      });
    });

    return listings;
  }
}
