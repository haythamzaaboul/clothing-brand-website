// server/routes/auth.js
import express from "express";
import bcrypt from "bcryptjs";
import { signJwt, readSessionFromCookie, requireAuth, cookieName } from "../middleware/authMiddleware.js";


const router = express.Router();
const isProd = process.env.NODE_ENV === "production";
const COOKIE_NAME = cookieName();


const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@shop.local";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD; // dev only
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH; // preferred


function setAuthCookie(res, token) {
res.cookie(COOKIE_NAME, token, {
httpOnly: true,
secure: isProd,
sameSite: "lax",
path: "/",
maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
});
}


router.use(readSessionFromCookie);


// POST /api/auth/login { email, password }
router.post("/login", async (req, res) => {
const { email, password } = req.body || {};
if (!email || !password) return res.status(400).json({ error: "Missing email or password" });


if (email !== ADMIN_EMAIL) return res.status(401).json({ error: "Invalid credentials" });


let ok = false;
if (ADMIN_PASSWORD_HASH) {
ok = await bcrypt.compare(password, ADMIN_PASSWORD_HASH);
} else if (ADMIN_PASSWORD) {
ok = password === ADMIN_PASSWORD; // dev only
} else {
return res.status(500).json({ error: "Admin password not configured" });
}


if (!ok) return res.status(401).json({ error: "Invalid credentials" });


const token = signJwt({ uid: "admin", email: ADMIN_EMAIL, role: "admin" });
setAuthCookie(res, token);
return res.json({ user: { uid: "admin", email: ADMIN_EMAIL, role: "admin" } });
});


// GET /api/auth/me -> returns current user if logged in
router.get("/me", requireAuth, (req, res) => {
res.json({ user: req.user });
});


// POST /api/auth/logout
router.post("/logout", (req, res) => {
res.clearCookie(COOKIE_NAME, { path: "/" });
res.json({ ok: true });
});


export default router;