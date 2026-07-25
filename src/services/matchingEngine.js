/**
 * Product matching engine.
 *
 * Different stores list the same physical product under different names,
 * e.g. "Canon EOS R50 Mirrorless Camera" vs "Canon R50 24MP Camera".
 * This module decides whether a freshly scraped listing belongs to an
 * existing canonical `products` row, or whether a new one should be created.
 *
 * Strategy (checked in order, first confident match wins):
 *   1. Exact model-number match within the same brand   -> confidence 1.00
 *   2. Brand match + high title similarity                -> confidence 0.75–0.95
 *   3. Spec fingerprint overlap (sensor/CPU/RAM/etc.)      -> confidence 0.60–0.85
 *   4. Below threshold -> treated as a new distinct product, flagged for
 *      manual review in the admin "Data collection" panel.
 */

import stringSimilarity from "string-similarity";
import { pool } from "../db/pool.js";

const AUTO_MATCH_THRESHOLD = 0.72;
const REVIEW_THRESHOLD = 0.55;

// Pull the likely model number out of a raw scraped title, e.g. "R50", "RTX 4060".
export function extractModelNumber(rawTitle, brand) {
  const cleaned = rawTitle.replace(new RegExp(brand, "i"), "").trim();
  const match = cleaned.match(/[A-Z]{0,4}\s?-?\d{2,5}[A-Z]{0,3}/i);
  return match ? match[0].replace(/\s+/g, "").toUpperCase() : null;
}

function normalizeTitle(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function specFingerprint(spec = {}) {
  return Object.values(spec).join(" ").toLowerCase();
}

/**
 * @param {object} listing  { rawTitle, brand, spec, category_id }
 * @returns {Promise<{productId: string|null, confidence: number, isNew: boolean}>}
 */
export async function matchListing(listing) {
  const { rawTitle, brand, spec, category_id } = listing;
  const modelNumber = extractModelNumber(rawTitle, brand);

  // 1. Exact model-number match within brand.
  if (modelNumber) {
    const { rows } = await pool.query(
      `SELECT id FROM products WHERE brand ILIKE $1 AND model_number = $2 LIMIT 1`,
      [brand, modelNumber]
    );
    if (rows.length) return { productId: rows[0].id, confidence: 1.0, isNew: false };
  }

  // 2. Fuzzy title similarity within the same brand/category.
  const { rows: candidates } = await pool.query(
    `SELECT id, canonical_name, spec FROM products
     WHERE brand ILIKE $1 AND ($2::uuid IS NULL OR category_id = $2)`,
    [brand, category_id || null]
  );

  let best = { productId: null, confidence: 0 };
  const normIncoming = normalizeTitle(rawTitle);

  for (const c of candidates) {
    const titleScore = stringSimilarity.compareTwoStrings(normIncoming, normalizeTitle(c.canonical_name));
    const specScore = spec
      ? stringSimilarity.compareTwoStrings(specFingerprint(spec), specFingerprint(c.spec))
      : 0;
    const combined = titleScore * 0.65 + specScore * 0.35;
    if (combined > best.confidence) best = { productId: c.id, confidence: combined };
  }

  if (best.confidence >= AUTO_MATCH_THRESHOLD) {
    return { productId: best.productId, confidence: best.confidence, isNew: false };
  }
  if (best.confidence >= REVIEW_THRESHOLD) {
    // Close, but not confident enough to auto-merge — surfaced in the admin
    // "Data collection" panel as a suggested match awaiting human review.
    return { productId: best.productId, confidence: best.confidence, isNew: false, needsReview: true };
  }

  return { productId: null, confidence: best.confidence, isNew: true };
}

export async function createCanonicalProduct({ rawTitle, brand, spec, category_id, image_url }) {
  const modelNumber = extractModelNumber(rawTitle, brand);
  const slug = normalizeTitle(rawTitle).replace(/\s+/g, "-");
  const { rows } = await pool.query(
    `INSERT INTO products (canonical_name, brand, model_number, category_id, spec, image_url, slug)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [rawTitle, brand, modelNumber, category_id, spec || {}, image_url, slug]
  );
  return rows[0].id;
}
