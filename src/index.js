import express from "express";
import cors from "cors";
import "dotenv/config";
import { productsRouter } from "./routes/products.js";
import { storesRouter } from "./routes/stores.js";
import { authRouter } from "./routes/auth.js";
import { alertsRouter } from "./routes/alerts.js";

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

app.use("/api/products", productsRouter);
app.use("/api/stores", storesRouter);
app.use("/api/auth", authRouter);
app.use("/api/alerts", alertsRouter);

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`LankaPrice API listening on :${PORT}`));
