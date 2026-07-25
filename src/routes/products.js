import { Router } from "express";
import { pool } from "../db/pool.js";

export const productsRouter = Router();

// GET /api/products/search?q=canon&category=Camera&brand=Canon&maxPrice=300000&inStock=true&sort=low
productsRouter.get("/search", async (req, res) => {
  const { q = "", category, brand, maxPrice, inStock, sort = "relevance" } = req.query;

  const clauses = [];
  const values = [];
  let i = 1;

  if (q) {
    clauses.push(`(p.canonical_name ILIKE $${i} OR p.brand ILIKE $${i} OR p.model_number ILIKE $${i})`);
    values.push(`%${q}%`); i++;
  }
  if (category) { clauses.push(`c.name = $${i}`); values.push(category); i++; }
  if (brand) { clauses.push(`p.brand = $${i}`); values.push(brand); i++; }

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";

  const orderBy = {
    low: "lowest_price ASC",
    high: "lowest_price DESC",
    stores: "store_count DESC",
    relevance: "store_count DESC",
  }[sort] || "store_count DESC";

  const sql = `
    SELECT p.id, p.canonical_name, p.brand, p.slug, p.image_url, c.name AS category,
           MIN(l.price) AS lowest_price,
           COUNT(DISTINCT l.store_id) AS store_count
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN listings l ON l.product_id = p.id
    ${where}
    GROUP BY p.id, c.name
    ${maxPrice ? `HAVING MIN(l.price) <= $${i}` : ""}
    ORDER BY ${orderBy}
    LIMIT 60;
  `;
  if (maxPrice) values.push(maxPrice);

  try {
    const { rows } = await pool.query(sql, values);
    res.json({ results: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "search_failed" });
  }
});

// GET /api/products/:slug — full detail with listings + price history
productsRouter.get("/:slug", async (req, res) => {
  try {
    const { rows: productRows } = await pool.query(
      `SELECT p.*, c.name AS category FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.slug = $1`,
      [req.params.slug]
    );
    if (!productRows.length) return res.status(404).json({ error: "not_found" });
    const product = productRows[0];

    const { rows: listings } = await pool.query(
      `SELECT l.*, s.name AS store_name, s.rating AS store_rating, s.website_url
       FROM listings l JOIN stores s ON s.id = l.store_id
       WHERE l.product_id = $1 ORDER BY l.price ASC`,
      [product.id]
    );

    const { rows: history } = await pool.query(
      `SELECT ph.price, ph.recorded_at FROM price_history ph
       JOIN listings l ON l.id = ph.listing_id
       WHERE l.product_id = $1 ORDER BY ph.recorded_at ASC`,
      [product.id]
    );

    res.json({ product, listings, history });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "fetch_failed" });
  }
});
