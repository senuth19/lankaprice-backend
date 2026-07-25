import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "../db/pool.js";

export const authRouter = Router();
const JWT_SECRET = process.env.JWT_SECRET || "change-me-in-production";

authRouter.post("/register", async (req, res) => {
  const { email, password, fullName } = req.body;
  if (!email || !password) return res.status(400).json({ error: "email_and_password_required" });
  try {
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      `INSERT INTO users (email, password_hash, full_name) VALUES ($1,$2,$3) RETURNING id, email, full_name`,
      [email, hash, fullName]
    );
    const token = jwt.sign({ userId: rows[0].id }, JWT_SECRET, { expiresIn: "7d" });
    res.status(201).json({ user: rows[0], token });
  } catch (err) {
    if (err.code === "23505") return res.status(409).json({ error: "email_already_registered" });
    console.error(err);
    res.status(500).json({ error: "register_failed" });
  }
});

authRouter.post("/login", async (req, res) => {
  const { email, password } = req.body;
  try {
    const { rows } = await pool.query(`SELECT * FROM users WHERE email = $1`, [email]);
    if (!rows.length) return res.status(401).json({ error: "invalid_credentials" });
    const ok = await bcrypt.compare(password, rows[0].password_hash);
    if (!ok) return res.status(401).json({ error: "invalid_credentials" });
    const token = jwt.sign({ userId: rows[0].id }, JWT_SECRET, { expiresIn: "7d" });
    res.json({ user: { id: rows[0].id, email: rows[0].email, full_name: rows[0].full_name }, token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "login_failed" });
  }
});

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "missing_token" });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "invalid_token" });
  }
}
