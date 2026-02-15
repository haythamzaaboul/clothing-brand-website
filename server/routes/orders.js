// server/routes/orders.js
import express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { requireAdmin, readSessionFromCookie } from "../middleware/authMiddleware.js";

const router = express.Router();

// Resolve data file
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(process.cwd(), "data");
const ORDERS_JSON = path.join(DATA_DIR, "orders.json");

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(ORDERS_JSON)) fs.writeFileSync(ORDERS_JSON, "[]", "utf8");
}

function readOrders() {
  ensureDataFile();
  try {
    const raw = fs.readFileSync(ORDERS_JSON, "utf8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function writeOrders(list) {
  ensureDataFile();
  // Atomic write: write to temp file then rename to prevent data corruption on crash
  const tmp = `${ORDERS_JSON}.tmp-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2), "utf8");
  fs.renameSync(tmp, ORDERS_JSON);
}

function calcTotals(items = []) {
  const subtotal = items.reduce((s, it) => s + Number(it.price || 0) * Number(it.qty || 0), 0);
  const shipping = 0; // COD flat shipping for now
  const total = subtotal + shipping;
  return { subtotal, shipping, total };
}

// Public: create order (Cash on Delivery for now)
router.post("/", (req, res) => {
  const body = req.body || {};
  const customer = body.customer || {};
  const items = Array.isArray(body.items) ? body.items : [];
  if (!customer.firstName || !customer.lastName || !customer.phone) {
    return res.status(400).json({ error: "Missing required customer fields" });
  }
  if (!items.length) return res.status(400).json({ error: "Cart is empty" });

  // Sanitize items
  const cleanItems = items.map(it => ({
    id: String(it.id ?? ""),
    name: String(it.name ?? ""),
    price: Number(it.price || 0),
    qty: Math.max(1, Number(it.qty || 1)),
    size: it.size ? String(it.size) : null,
    color: it.color ? String(it.color) : null,
  }));

  const now = new Date().toISOString();
  const order = {
    id: crypto.randomUUID(),
    createdAt: now,
    paymentMethod: "COD",
    customer: {
      firstName: String(customer.firstName),
      lastName: String(customer.lastName),
      phone: String(customer.phone),
      address: customer.address ? String(customer.address) : "",
      city: customer.city ? String(customer.city) : "",
      note: customer.note ? String(customer.note) : "",
    },
    items: cleanItems,
    totals: calcTotals(cleanItems),
    // status fields for admin table
    status: "new", // new | contacted | in_progress | delivered | closed | abandoned
    contacted: false,
    started: false,
    delivered: false,
    closed: false,
    abandoned: false,
    details: "",
  };

  const orders = readOrders();
  orders.unshift(order); // newest first
  writeOrders(orders);

  return res.status(201).json({ order });
});

// Admin: list all orders
router.get("/", readSessionFromCookie, requireAdmin, (req, res) => {
  const orders = readOrders();
  res.json({ orders });
});

// Admin: update order
router.put("/:id", readSessionFromCookie, requireAdmin, (req, res) => {
  const { id } = req.params;
  const patch = req.body || {};
  const orders = readOrders();
  const idx = orders.findIndex(o => o.id === id);
  if (idx === -1) return res.status(404).json({ error: "Order not found" });

  const allowed = ["status", "contacted", "started", "delivered", "closed", "abandoned", "details"];
  for (const k of allowed) {
    if (k in patch) orders[idx][k] = patch[k];
  }
  orders[idx].updatedAt = new Date().toISOString();
  writeOrders(orders);
  res.json({ order: orders[idx] });
});

export default router;