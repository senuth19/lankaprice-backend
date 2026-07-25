import { Router } from "express";
import { pool } from "../db/pool.js";

export const storesRouter = Router();

storesRouter.get("/", async (_req, res) => {
  const { rows } = await pool.query(`SELECT id, name, slug, website_url, rating, categories FROM stores WHERE is_active ORDER BY rating DESC`);
  res.json({ stores: rows });
});

storesRouter.get("/:slug", async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM stores WHERE slug = $1`, [req.params.slug]);
  if (!rows.length) return res.status(404).json({ error: "not_found" });

  const { rows: listings } = await pool.query(
    `SELECT p.canonical_name, p.slug, l.price FROM listings l
     JOIN products p ON p.id = l.product_id WHERE l.store_id = $1 ORDER BY l.scraped_at DESC LIMIT 40`,
    [rows[0].id]
  );
  res.json({ store: rows[0], listings });
});
