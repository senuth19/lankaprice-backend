import { BaseScraper } from "../BaseScraper.js";

/**
 * Example CRAWLER-based scraper (no public API/feed available).
 *
 * The CSS selectors below are placeholders — inspect the real store's
 * product listing page and replace `.product-item`, `.product-title`, etc.
 * with the actual markup before running this against a live site. Always
 * check the store's robots.txt and terms of service, and prefer their
 * official API or a product feed when one exists (see xmlFeedScraper.js
 * for that pattern).
 */
export class CameraLkScraper extends BaseScraper {
  constructor() {
    super({ storeSlug: "cameralk", categoryId: null }); // set categoryId to the real "Camera" category UUID
  }

  async fetchListings() {
    return this.withBrowserPage(async (page) => {
      const listings = [];
      let pageNum = 1;

      while (true) {
        await page.goto(`https://cameralk.lk/shop/page/${pageNum}/`, { waitUntil: "networkidle" });
        const items = await page.$$eval(".product-item", (nodes) =>
          nodes.map((n) => ({
            rawTitle: n.querySelector(".product-title")?.textContent?.trim() || "",
            priceText: n.querySelector(".price")?.textContent?.trim() || "",
            productUrl: n.querySelector("a")?.href || "",
            imageUrl: n.querySelector("img")?.src || "",
            stockText: n.querySelector(".stock-status")?.textContent?.trim() || "",
          }))
        );

        if (!items.length) break;

        for (const it of items) {
          if (!it.rawTitle || !it.productUrl) continue;
          listings.push({
            rawTitle: it.rawTitle,
            brand: guessBrand(it.rawTitle),
            price: parsePriceLKR(it.priceText),
            stockStatus: mapStock(it.stockText),
            warranty: "1 Year Local Warranty", // replace with real selector if the store shows it
            productUrl: it.productUrl,
            imageUrl: it.imageUrl,
            spec: {}, // fill in from the product detail page if specs aren't on the listing page
          });
        }

        pageNum++;
        if (pageNum > 25) break; // safety cap
      }

      return listings;
    });
  }
}

function parsePriceLKR(text) {
  const digits = text.replace(/[^0-9.]/g, "");
  return digits ? parseFloat(digits) : 0;
}

function mapStock(text) {
  const t = text.toLowerCase();
  if (t.includes("out")) return "out_of_stock";
  if (t.includes("low") || t.includes("limited")) return "low_stock";
  if (t.includes("in stock") || t.includes("available")) return "in_stock";
  return "unknown";
}

const KNOWN_BRANDS = ["Canon", "Sony", "Nikon", "Fujifilm", "Panasonic", "Olympus"];
function guessBrand(title) {
  return KNOWN_BRANDS.find((b) => title.toLowerCase().includes(b.toLowerCase())) || title.split(" ")[0];
}
