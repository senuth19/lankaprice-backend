import { BaseScraper } from "../BaseScraper.js";

/**
 * Real, working scraper for nanotek.lk — built from the site's actual
 * catalogue pages (checked live). Instead of relying on CSS class names
 * (which change often when a store updates its theme), this reads:
 *   - the product URL pattern: nanotek.lk/product/<slug>
 *   - the visible price text: "135,000 LKR 149,000 LKR"
 *   - the visible stock text: "In Stock" / "Out of Stock" / "Pre Order"
 * and derives the product title from the URL slug itself, which is far
 * more stable than any CSS selector.
 *
 * Add more category page URLs to CATEGORY_URLS below to expand coverage
 * (mobiles, laptops, TVs, etc. all live at nanotek.lk/category/<slug>).
 */

const CATEGORY_URLS = [
  "https://www.nanotek.lk/category/mobile-phones-tablets",
  "https://www.nanotek.lk/category/laptop",
  "https://www.nanotek.lk/category/television-tv",
  "https://www.nanotek.lk/category/console-handheld-gaming",
];

const KNOWN_BRANDS = ["Honor", "Oneplus", "Oscal", "Apple", "Asus", "Msi", "Acer", "Samsung", "Xiaomi", "Redmi", "Lenovo", "Dell", "Hp", "Sony", "Lg", "Tcl", "Hisense"];

function titleFromSlug(slug) {
  return slug
    .split("-")
    .map((w) => (w.length ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

function guessBrand(title) {
  const found = KNOWN_BRANDS.find((b) => title.toLowerCase().startsWith(b.toLowerCase()));
  return found || title.split(" ")[0];
}

export class NanotekScraper extends BaseScraper {
  constructor() {
    super({ storeSlug: "nanotek", categoryId: null });
  }

  async fetchListings() {
    return this.withBrowserPage(async (page) => {
      const listings = [];
      const seen = new Set();

      for (const url of CATEGORY_URLS) {
        try {
          await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
        } catch (err) {
          console.warn(`[nanotek] could not load ${url}: ${err.message}`);
          continue;
        }

        const raw = await page.$$eval('a[href*="/product/"]', (nodes) =>
          nodes.map((n) => ({
            href: n.href,
            text: n.textContent.replace(/\s+/g, " ").trim(),
            img: n.querySelector("img")?.src || "",
          }))
        );

        for (const item of raw) {
          if (!item.href || seen.has(item.href)) continue;
          seen.add(item.href);

          const priceMatches = [...item.text.matchAll(/([\d,]+)\s*LKR/g)].map((m) =>
            parseFloat(m[1].replace(/,/g, ""))
          );
          if (!priceMatches.length) continue; // not a real product card, skip

          const slug = item.href.split("/product/")[1]?.replace(/\/$/, "") || "";
          if (!slug) continue;
          const title = titleFromSlug(slug);

          const lower = item.text.toLowerCase();
          const stockStatus = lower.includes("out of stock")
            ? "out_of_stock"
            : lower.includes("pre order")
            ? "unknown"
            : "in_stock";

          listings.push({
            rawTitle: title,
            brand: guessBrand(title),
            price: Math.min(...priceMatches), // when 2 prices shown, the lower one is the current/sale price
            stockStatus,
            warranty: null,
            productUrl: item.href,
            imageUrl: item.img,
            spec: {},
          });
        }
      }

      return listings;
    });
  }
}
