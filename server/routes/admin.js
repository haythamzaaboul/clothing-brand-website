// server/routes/admin.js
import express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { requireAdmin } from "../middleware/authMiddleware.js";

// ESM-safe multer import (works whether default or CJS)
import multerImport from "multer";
const multer = multerImport.default || multerImport;

const router = express.Router();

// All admin routes require admin authentication
router.use(requireAdmin);

/* --------------------------- Stable paths --------------------------- */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// server/ directory (parent of routes/)
const serverDir = path.resolve(__dirname, "..");
// project root (parent of server/)
const projectRoot = path.resolve(serverDir, "..");

// Public assets live in client/public/assets  (sibling of server/)
export const CLIENT_ASSETS =
  process.env.CLIENT_ASSETS || path.join(projectRoot, "client", "public", "assets");

// products.json lives in server/data/
export const DATA_DIR =
  process.env.DATA_DIR || path.join(serverDir, "data");
export const PRODUCTS_JSON =
  process.env.PRODUCTS_JSON || path.join(DATA_DIR, "products.json");

// ensure dirs exist
for (const p of [CLIENT_ASSETS, DATA_DIR]) {
  fs.mkdirSync(p, { recursive: true });
}

/* ------------------------- Multer: uploads -------------------------- */
const EXT_FROM_MIME = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "video/ogg": ".ogv",
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, CLIENT_ASSETS),
  filename: (_req, file, cb) => {
    const originalExt = (path.extname(file.originalname) || "").toLowerCase();
    const fallbackExt = EXT_FROM_MIME[file.mimetype] || "";
    const ext = originalExt || fallbackExt || "";
    const baseRaw = path.basename(file.originalname, originalExt || fallbackExt);
    const base = (baseRaw || "media").replace(/[^a-z0-9-_]+/gi, "-").slice(0, 40);
    const id = crypto.randomBytes(5).toString("hex");
    cb(null, `${base}-${id}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 200 * 1024 * 1024, files: 20 }, // allow large videos
  fileFilter: (_req, file, cb) => {
    const isImage = /^image\/(png|jpe?g|webp|gif)$/i.test(file.mimetype);
    const isVideo = /^video\/(mp4|webm|quicktime|ogg)$/i.test(file.mimetype);
    if (!isImage && !isVideo) {
      return cb(new Error("Only images (png/jpg/webp/gif) or videos (mp4/webm/mov/ogg) are allowed"));
    }
    cb(null, true);
  },
});

/** Uploads (images + videos). Field name: "files" */
router.post("/uploads", (req, res) => {
  upload.array("files")(req, res, (err) => {
    if (err) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({ error: "File too large", limit: "200MB" });
      }
      return res.status(400).json({ error: err.message || "Upload failed" });
    }
    const files = (req.files || []).map((f) => {
      const url = `/assets/${f.filename}`;
      const src = `src/assets/${f.filename}`;
      const kind = f.mimetype.startsWith("video/") ? "video" : "image";
      return { filename: f.filename, url, src, size: f.size, type: f.mimetype, kind };
    });
    res.json({ files });
  });
});

/* ----------------------- products helpers -------------------------- */
function safeReadProducts() {
  try {
    const raw = fs.readFileSync(PRODUCTS_JSON, "utf-8");
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}
function atomicWrite(filePath, data) {
  const tmp = `${filePath}.tmp-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, filePath);
}
const slugify = (s = "") =>
  s.toString()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");

/** Normalize media arrays coming from client */
function normalizeMedia(arr) {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((x) => {
      if (typeof x === "string") return x.startsWith("/assets/") ? `src${x}` : x;
      if (x?.src) return x.src;
      if (x?.url) return x.url.startsWith("/assets/") ? `src${x.url}` : x.url;
      return null;
    })
    .filter(Boolean);
}

/* ------------------------------ CREATE ----------------------------- */
// POST /api/admin/products
router.post("/products", express.json({ limit: "4mb" }), (req, res) => {
  const p = req.body || {};

  const id = (p.id && String(p.id)) || "p_" + Math.random().toString(36).slice(2, 12);
  const name = (p.name ?? p.title ?? "").toString().trim();
  if (!name) return res.status(400).json({ error: "Missing name" });

  const slug = (p.slug && String(p.slug)) || slugify(name);
  const category = p.category || "";
  const description = p.description || "";
  const price = Number(p.price ?? p.priceMAD ?? 0);

  const images = normalizeMedia(p.images);
  const videos = normalizeMedia(p.videos);

  const stockBySize =
    p.stockBySize && typeof p.stockBySize === "object"
      ? Object.fromEntries(
          Object.entries(p.stockBySize).map(([k, v]) => [k, Math.max(0, Number(v) || 0)])
        )
      : {};

  const sizes =
    Array.isArray(p.sizes) && p.sizes.length
      ? p.sizes
      : Object.entries(stockBySize)
          .filter(([, q]) => q > 0)
          .map(([k]) => k);

  const total =
    p.limitedQty?.total ??
    Object.values(stockBySize).reduce((a, b) => a + (Number(b) || 0), 0);
  const left = p.limitedQty?.left ?? total;

  const item = {
    id,
    name,
    slug,
    category,
    price,
    description,
    sizes,
    stockBySize,
    limitedQty: { total, left },
    images,
    videos, // new optional field
    status: p.status || "active",
  };

  const list = safeReadProducts();
  if (list.some((x) => x.id === item.id || (item.slug && x.slug === item.slug))) {
    return res.status(409).json({ error: "Duplicate id/slug" });
  }
  list.push(item);
  atomicWrite(PRODUCTS_JSON, list);
  res.status(201).json({ ok: true, id: item.id });
});

/* ------------------------------ UPDATE ----------------------------- */
// PUT/PATCH /api/admin/products/:id
router.put("/products/:id", express.json({ limit: "4mb" }), upsertById);
router.patch("/products/:id", express.json({ limit: "4mb" }), upsertById);

function upsertById(req, res) {
  const { id } = req.params;
  const body = req.body || {};
  const list = safeReadProducts();
  const idx = list.findIndex((x) => String(x.id) === String(id));
  if (idx === -1) return res.status(404).json({ error: "Not found" });

  const existing = list[idx];

  // Fields we allow to change/normalize
  const name = (body.name ?? body.title ?? existing.name).toString();
  const slug = body.slug ? String(body.slug) : existing.slug || slugify(name);
  const category = body.category ?? existing.category ?? "";
  const description = body.description ?? existing.description ?? "";
  const price = Number(body.price ?? body.priceMAD ?? existing.price ?? 0);

  // normalize media if provided; otherwise keep existing
  const images = body.images !== undefined ? normalizeMedia(body.images) : existing.images || [];
  const videos = body.videos !== undefined ? normalizeMedia(body.videos) : existing.videos || [];

  // stock
  let stockBySize = existing.stockBySize || {};
  if (body.stockBySize && typeof body.stockBySize === "object") {
    stockBySize = Object.fromEntries(
      Object.entries(body.stockBySize).map(([k, v]) => [k, Math.max(0, Number(v) || 0)])
    );
  }

  // sizes
  let sizes = existing.sizes || [];
  if (Array.isArray(body.sizes)) {
    sizes = body.sizes;
  } else if (body.stockBySize) {
    sizes = Object.entries(stockBySize).filter(([, q]) => q > 0).map(([k]) => k);
  }

  // limitedQty
  const totalFromStock = Object.values(stockBySize).reduce((a, b) => a + (Number(b) || 0), 0);
  const total = body.limitedQty?.total ?? existing.limitedQty?.total ?? totalFromStock;
  const left =
    body.limitedQty?.left ??
    existing.limitedQty?.left ??
    totalFromStock;

  const updated = {
    ...existing,
    name,
    slug,
    category,
    price,
    description,
    sizes,
    stockBySize,
    limitedQty: { total, left },
    images,
    videos,
    status: body.status ?? existing.status ?? "active",
  };

  // prevent slug conflicts (except with itself)
  if (list.some((x, i) => i !== idx && updated.slug && x.slug === updated.slug)) {
    return res.status(409).json({ error: "Duplicate slug" });
  }

  list[idx] = updated;
  atomicWrite(PRODUCTS_JSON, list);
  return res.json({ ok: true, id, item: updated });
}

/* ------------------------------ DELETE ----------------------------- */
// DELETE /api/admin/products/:id
router.delete("/products/:id", (req, res) => {
  const { id } = req.params;
  const list = safeReadProducts();
  const next = list.filter((x) => String(x.id) !== String(id));
  if (next.length === list.length) return res.status(404).json({ error: "Not found" });
  atomicWrite(PRODUCTS_JSON, next);
  res.json({ ok: true });
});

export default router;
