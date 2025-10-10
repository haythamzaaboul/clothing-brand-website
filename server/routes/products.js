// server/routes/products.js (ESM)
import express from "express";
import { readFile } from "fs/promises";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();



// ✅ correct path: server/data/products.json (note the "..")
const PRODUCTS_FILE = path.join(__dirname, "..", "data", "products.json");

// helper to read raw file and compute strong ETag
async function readRawAndEtag() {
  let raw = "[]";
  try {
    raw = await readFile(PRODUCTS_FILE, "utf-8");
  } catch (e) {
    if (e.code !== "ENOENT") throw e; // only ignore "file not found"
  }
  const etag = `"${crypto.createHash("sha1").update(raw).digest("hex")}"`;
  return { raw, etag };
}

// PUBLIC: list (with simple pagination)
// final URL will be /api/products when mounted at /api
router.get("/products", async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page ?? "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit ?? "120", 10)));

    const { raw } = await readRawAndEtag();
    const items = JSON.parse(raw);
    const start = (page - 1) * limit;
    const slice = Array.isArray(items) ? items.slice(start, start + limit) : [];

    // Cache this page briefly; compute ETag for the slice
    const body = JSON.stringify({ items: slice, total: items.length || 0, page, limit });
    const etag = `"${crypto.createHash("sha1").update(body).digest("hex")}"`;

    if (req.header("If-None-Match") === etag) return res.status(304).end();

    res.set({
      "Cache-Control": "public, max-age=60, s-maxage=300",
      "ETag": etag,
      "Vary": "Accept-Encoding, Origin",
      "Content-Type": "application/json; charset=utf-8",
    });
    res.send(body);
  } catch (e) { next(e); }
});

// PUBLIC: detail
router.get("/products/:id", async (req, res, next) => {
  try {
    const { raw } = await readRawAndEtag();
    const items = JSON.parse(raw);
    const id = String(req.params.id);
    const p = (Array.isArray(items) ? items : []).find(x => String(x.id ?? x._id) === id);

    if (!p) {
      res.set("Cache-Control", "no-store");
      return res.status(404).json({ error: "Product not found" });
    }

    // lightly cache details (tune as you wish)
    res.set({
      "Cache-Control": "public, max-age=120, s-maxage=600",
      "Content-Type": "application/json; charset=utf-8",
    });
    res.json(p);
  } catch (e) { next(e); }
});

export default router;
