// server/server.js  (Express 5, ESM)
import express from "express";
import helmet from "helmet";
import cors from "cors";
import compression from "compression";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import morgan from "morgan";
import crypto from "crypto";
import dotenv from "dotenv";
import nodemailer from "nodemailer";

import authRouter from "./routes/auth.js";
import productsRouter from "./routes/products.js";
import ordersRouter from "./routes/orders.js";
import adminRouter, { CLIENT_ASSETS } from "./routes/admin.js";
import settingsRouter from "./routes/settings.js";
import { readSessionFromCookie, requireAdmin } from "./middleware/authMiddleware.js";

dotenv.config();

/* ========= STARTUP VALIDATION ========= */
if (!process.env.JWT_SECRET) {
  console.error("FATAL: JWT_SECRET environment variable is required.");
  process.exit(1);
}

/* ========= ENV & CONSTANTS ========= */
const isProd = process.env.NODE_ENV === "production";
const PORT = process.env.PORT || 4000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? "http://localhost:5173";

// SMTP / Contact
const {
  SMTP_HOST,
  SMTP_PORT = 465,
  SMTP_SECURE = "true", // "true" for 465, "false" for 587
  SMTP_USER,
  SMTP_PASS,
  TO_EMAIL = "zaaboulhaytham@gmail.com",
} = process.env;

/* ========= RUNTIME SETTINGS ========= */
const settings = {
  siteBlocked: false,   // if true, non-admin actions get 503
  checkoutOpen: true,   // if false, POST /api/orders returns 423
};

/* ========= APP BOOT ========= */
const app = express();

app.set("trust proxy", false);
app.disable("x-powered-by");
app.use(morgan(isProd ? "combined" : "dev"));

// Security
app.use(helmet());
if (isProd) {
  app.use(helmet.hsts({ maxAge: 31536000, includeSubDomains: true, preload: true }));
}

/* ---- CORS (MUST be before routes) ---- */
const ALLOWED_ORIGINS = (process.env.CORS_ORIGINS?.split(",") || [
  "http://localhost:5173",
  "http://localhost:5174",
]).map((s) => s.trim());

const corsConfig = {
  origin: (origin, cb) => {
    if (!origin) return cb(null, true); // non-browser or same-origin
    return ALLOWED_ORIGINS.includes(origin)
      ? cb(null, true)
      : cb(new Error("CORS: origin not allowed"));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};
app.use(cors(corsConfig)); // handles preflights

/* ---- Parsers / Compression / Cookies ---- */
app.use(compression());
app.use(express.json({ limit: "1mb" }));    // keep parsers before routes
app.use(cookieParser());

// ✅ make session available to ALL routes (must come AFTER cookieParser)
app.use(readSessionFromCookie);

/* ---- Static for uploads (must be before routes) ---- */
app.use("/assets", express.static(CLIENT_ASSETS));

/* ---- Rate limits ---- */
app.use("/api/auth/", rateLimit({
  windowMs: 60_000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
}));
app.use("/api/orders", rateLimit({
  windowMs: 60_000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
}));
app.use("/api/contact", rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false },
}));

/* ---- Guard: enforce JSON for write ops ---- */
const WRITE = ["POST", "PUT", "PATCH"];
app.use((req, res, next) => {
  if (!WRITE.includes(req.method)) return next();

  // 1) allow multipart uploads
  if (req.is("multipart/form-data")) return next();

  // 2) allow admin upload paths
  if (req.path.startsWith("/api/admin/uploads")) {
    return next();
  }

  // 3) everything else must be JSON
  if (!req.is("application/json")) {
    return res
      .status(415)
      .type("application/json; charset=utf-8")
      .set("Cache-Control", "no-store")
      .json({ error: "Use Content-Type: application/json" });
  }
  next();
});

/* ---- Default response type for API ---- */
app.use((req, res, next) => {
  res.type("application/json; charset=utf-8");
  next();
});

/* ========= HEALTH ========= */
app.get("/__health", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, env: process.env.NODE_ENV || "development" });
});

/* ========= PUBLIC SETTINGS ========= */
app.get("/api/settings/public", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({
    siteBlocked: settings.siteBlocked,
    checkoutOpen: settings.checkoutOpen,
    currency: "MAD",
    whatsappCTA: true,
  });
});

/* ========= SITE BLOCK (maintenance gate) ========= */
app.use((req, res, next) => {
  const isAdminAPI = req.path.startsWith("/api/admin");
  if (settings.siteBlocked && !isAdminAPI) {
    res.set("Retry-After", "120");
    return res.status(503).json({ error: "Site temporarily unavailable" });
  }
  next();
});

/* ========= API ROUTES ========= */
// Admin routes (auth enforced inside adminRouter)
app.use("/api/admin", adminRouter);

// Public/product reads
app.use("/api", productsRouter);

// Auth & settings
app.use("/api/auth", authRouter);
app.use("/api/settings", settingsRouter);

// Orders (router) + demo POST /api/orders endpoint
app.use("/api/orders", ordersRouter);

app.post("/api/orders", (req, res) => {
  if (!settings.checkoutOpen) {
    res.set("Retry-After", "300");
    return res.status(423).json({ error: "Checkout is temporarily closed" });
  }
  const { productId, qty } = req.body || {};
  const n = Number(qty);
  if (!productId || !Number.isInteger(n) || n <= 0) {
    return res.status(400).json({ error: "Invalid productId or qty" });
  }
  res.set("Cache-Control", "no-store");
  res.status(201).json({ ok: true, orderId: crypto.randomUUID() });
});

/* ========= CONTACT ENDPOINT ========= */
app.post("/api/contact", async (req, res) => {
  try {
    const { name, email, phone, subject, message } = req.body || {};

    if (!name || !email || !message) {
      return res.status(400).json({ ok: false, msg: "Champs requis manquants." });
    }
    if (String(message).length > 5000) {
      return res.status(400).json({ ok: false, msg: "Message trop long." });
    }

    // Validate email format to prevent header injection
    const emailStr = String(email).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailStr)) {
      return res.status(400).json({ ok: false, msg: "Email invalide." });
    }

    // Strip newlines/carriage returns from header-used fields to prevent email header injection
    const safeName = String(name).replace(/[\r\n]/g, " ").trim().slice(0, 200);
    const safeEmail = emailStr.replace(/[\r\n]/g, "").slice(0, 254);
    const safePhone = String(phone || "-").replace(/[\r\n]/g, " ").trim().slice(0, 30);
    const safeSubject = String(subject || "").replace(/[\r\n]/g, " ").trim().slice(0, 200);
    const safeMessage = String(message).slice(0, 5000);

    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT),
      secure: String(SMTP_SECURE).toLowerCase() === "true",
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });

    const text = [
      "Nouveau message de contact",
      `Nom: ${safeName}`,
      `Email: ${safeEmail}`,
      `Téléphone: ${safePhone}`,
      `Objet: ${safeSubject || "-"}`,
      "",
      safeMessage || "",
    ].join("\n");

    const html = `
      <h2>Nouveau message de contact</h2>
      <p><strong>Nom :</strong> ${escapeHtml(safeName)}</p>
      <p><strong>Email :</strong> ${escapeHtml(safeEmail)}</p>
      <p><strong>Téléphone :</strong> ${escapeHtml(safePhone)}</p>
      <p><strong>Objet :</strong> ${escapeHtml(safeSubject || "-")}</p>
      <hr/>
      <pre style="white-space:pre-wrap;font:inherit">${escapeHtml(safeMessage || "")}</pre>
    `;

    await transporter.sendMail({
      from: `"MyBrand contact" <${SMTP_USER}>`,
      to: TO_EMAIL,
      replyTo: safeEmail,
      subject: safeSubject ? `[Contact] ${safeSubject}` : "[Contact] Nouveau message",
      text,
      html,
    });

    res.set("Cache-Control", "no-store");
    return res.json({ ok: true, msg: "Message envoyé avec succès." });
  } catch (err) {
    console.error("MAIL ERROR:", err);
    res.set("Cache-Control", "no-store");
    return res.status(500).json({ ok: false, msg: "Erreur d'envoi." });
  }
});

function escapeHtml(s = "") {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

/* ---- Admin toggles ---- */
app.post("/api/admin/toggle-block", requireAdmin, (req, res) => {
  settings.siteBlocked = Boolean(req.body?.siteBlocked);
  settings.checkoutOpen = Boolean(req.body?.checkoutOpen ?? settings.checkoutOpen);
  res.set("Cache-Control", "no-store");
  res.json({ ok: true, settings });
});

/* ========= 404 & ERROR HANDLERS ========= */
app.use((req, res) => {
  res.status(404).set("Cache-Control", "no-store").json({ error: "Not Found" });
});

app.use((err, req, res, next) => {
  console.error(err);
  const status = err.status || 500;
  // Don't leak internal error details in production
  const message = isProd && status >= 500 ? "Internal Server Error" : (err.message || "Internal Server Error");
  res
    .status(status)
    .type("application/json; charset=utf-8")
    .set("Cache-Control", "no-store")
    .json({ error: message });
});

/* ========= START ========= */
app.listen(PORT, () => {
  console.log(
    `API running on http://localhost:${PORT}  (env=${process.env.NODE_ENV || "development"})`
  );
});
