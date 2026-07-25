import * as cheerio from "cheerio";
import { BaseScraper } from "../BaseScraper.js";

/**
 * Real, working scraper for nanotek.lk — plain HTTP fetch + HTML parsing
 * (no headless browser). nanotek.lk's catalogue pages are server-rendered,
 * so a full Chromium instance isn't needed — this avoids the whole class
 * of "missing shared library" / browser-launch failures that show up on
 * minimal hosting containers like Railway's.
 *
 * Extraction strategy (same as before, just without Playwright):
 *   - product URL pattern: nanotek.lk/product/<slug>
 *   - visible price text: "135,000 LKR 149,000 LKR"
 *   - visible stock text: "In Stock" / "Out of Stock" / "Pre Order"
 * Title is derived from the URL slug, which is far more stable than any
 * CSS class name.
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
    const listings = [];
    const seen = new Set();

    for (const url of CATEGORY_URLS) {
      let html;
      try {
        const res = await fetch(url, {
          headers: { "User-Agent": "Mozilla/5.0 (compatible; LankaPriceBot/1.0)" },
        });
        if (!res.ok) {
          console.warn(`[nanotek] ${url} returned HTTP ${res.status}`);
          continue;
        }
        html = await res.text();
      } catch (err) {
        console.warn(`[nanotek] could not load ${url}: ${err.message}`);
        continue;
      }

      const $ = cheerio.load(html);

      $('a[href*="/product/"]').each((_, el) => {
        const $el = $(el);
        const href = $el.attr("href");
        if (!href || seen.has(href)) return;

        const text = $el.text().replace(/\s+/g, " ").trim();
        const priceMatches = [...text.matchAll(/([\d,]+)\s*LKR/g)].map((m) =>
          parseFloat(m[1].replace(/,/g, ""))
        );
        if (!priceMatches.length) return; // not a full product card, skip (e.g. a bare image link)

        seen.add(href);

        const slug = href.split("/product/")[1]?.replace(/\/$/, "") || "";
        if (!slug) return;
        const title = titleFromSlug(slug);

        const lower = text.toLowerCase();
        const stockStatus = lower.includes("out of stock")
          ? "out_of_stock"
          : lower.includes("pre order")
          ? "unknown"
          : "in_stock";

        const imgSrc = $el.find("img").attr("src") || $el.find("img").attr("data-src") || "";

        listings.push({
          rawTitle: title,
          brand: guessBrand(title),
          price: Math.min(...priceMatches), // when 2 prices shown, the lower one is the current/sale price
          stockStatus,
          warranty: null,
          productUrl: href.startsWith("http") ? href : `https://www.nanotek.lk${href}`,
          imageUrl: imgSrc,
          spec: {},
        });
      });
    }

    return listings;
  }
}
