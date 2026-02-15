import express from "express";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { requireAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();

// Resolve data directory relative to this file
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, "..", "data");
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");

const DEFAULTS = {
  checkoutBlocked: false,
  minOrderAmount: 0,
  shopOpen: true,
  bannerEnabled: false,
  bannerText: "",
  whatsappChannelUrl: ""
};

function normalize(p = {}) {
  return {
    checkoutBlocked: !!p.checkoutBlocked,
    minOrderAmount: Math.max(0, Number(p.minOrderAmount || 0)),
    shopOpen: p.shopOpen !== false, // default true
    bannerEnabled: !!p.bannerEnabled,
    bannerText: String(p.bannerText || ""),
    whatsappChannelUrl: String(p.whatsappChannelUrl || "")
  };
}

async function readSettings() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const txt = await fs.readFile(SETTINGS_FILE, "utf8").catch(() => "");
    const obj = txt ? JSON.parse(txt) : {};
    return normalize({ ...DEFAULTS, ...obj });
  } catch (e) {
    // if file is corrupted or unreadable, fall back to defaults
    return { ...DEFAULTS };
  }
}

async function writeSettings(s) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  // simple write; if you want stricter atomic writes you can write to a tmp file then rename
  await fs.writeFile(SETTINGS_FILE, JSON.stringify(s, null, 2), "utf8");
}

function pickSettingsFromBody(body) {
  const src = body?.settings ?? body ?? {};
  return normalize(src);
}

/**
 * GET /api/settings
 * Public (read-only) — used by the storefront (Checkout.jsx) & AdminSettings.jsx
 * Response shape: { settings: {...} }
 */
router.get("/", async (_req, res) => {
  const settings = await readSettings();
  res.json({ settings });
});

/**
 * PUT /api/settings
 * Protected — admin only
 * Accepts either {settings:{...}} or a flat object body
 * Returns { settings: {...} }
 */
router.put("/", requireAdmin, async (req, res) => {
  try {
    const incoming = pickSettingsFromBody(req.body);
    const current = await readSettings();
    const merged = normalize({ ...current, ...incoming });
    await writeSettings(merged);
    res.json({ settings: merged });
  } catch (e) {
    res.status(500).json({ error: e?.message || "Failed to save settings" });
  }
});

export default router;
