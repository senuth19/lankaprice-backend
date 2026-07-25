import { Router } from "express";
import { pool } from "../db/pool.js";
import { requireAuth } from "./auth.js";

export const alertsRouter = Router();
alertsRouter.use(requireAuth);

// POST /api/alerts { productId, targetPrice, channel }
alertsRouter.post("/", async (req, res) => {
  const { productId, targetPrice, channel = "email" } = req.body;
  const { rows } = await pool.query(
    `INSERT INTO price_alerts (user_id, product_id, target_price, channel)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [req.user.userId, productId, targetPrice, channel]
  );
  res.status(201).json({ alert: rows[0] });
});

alertsRouter.get("/", async (req, res) => {
  const { rows } = await pool.query(
    `SELECT a.*, p.canonical_name, p.slug FROM price_alerts a
     JOIN products p ON p.id = a.product_id
     WHERE a.user_id = $1 AND a.is_active = true ORDER BY a.created_at DESC`,
    [req.user.userId]
  );
  res.json({ alerts: rows });
});

alertsRouter.delete("/:id", async (req, res) => {
  await pool.query(`UPDATE price_alerts SET is_active = false WHERE id = $1 AND user_id = $2`, [req.params.id, req.user.userId]);
  res.status(204).end();
});

/**
 * Called by the cron job (see scrapers/run-all.js) after each price sync.
 * Finds alerts whose target has been reached and marks them triggered.
 * Actual email/WhatsApp delivery is left to a notification provider
 * (e.g. Postmark for email, WhatsApp Business API) — wire the provider
 * call in where marked below.
 */
export async function evaluateAlerts() {
  const { rows: due } = await pool.query(`
    SELECT a.id, a.user_id, a.channel, u.email, p.canonical_name, MIN(l.price) AS current_price
    FROM price_alerts a
    JOIN users u ON u.id = a.user_id
    JOIN products p ON p.id = a.product_id
    JOIN listings l ON l.product_id = p.id
    WHERE a.is_active = true AND a.triggered_at IS NULL
    GROUP BY a.id, a.user_id, a.channel, u.email, p.canonical_name
    HAVING MIN(l.price) <= MAX(a.target_price)
  `);

  for (const alert of due) {
    // TODO: send via Postmark/SES (channel = email) or WhatsApp Business API (channel = whatsapp)
    console.log(`[alert] ${alert.email} — ${alert.canonical_name} hit Rs. ${alert.current_price}`);
    await pool.query(`UPDATE price_alerts SET triggered_at = now() WHERE id = $1`, [alert.id]);
  }
  return due.length;
}
