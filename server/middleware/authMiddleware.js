// server/middleware/authMiddleware.js
import jwt from "jsonwebtoken";


const isProd = process.env.NODE_ENV === "production";
const COOKIE_NAME = isProd ? "__Host-sid" : "sid";


export function signJwt(payload, options = {}) {
const secret = process.env.JWT_SECRET;
if (!secret) throw new Error("JWT_SECRET missing");
return jwt.sign(payload, secret, { expiresIn: "7d", ...options });
}


export function verifyJwt(token) {
try {
return jwt.verify(token, process.env.JWT_SECRET);
} catch {
return null;
}
}


export function readSessionFromCookie(req, res, next) {
const token = req.cookies?.[COOKIE_NAME];
if (!token) return next();
const user = verifyJwt(token);
if (user) req.user = user; // { uid, email, role }
return next();
}


export function requireAuth(req, res, next) {
if (!req.user) return res.status(401).json({ error: "Unauthenticated" });
next();
}


export function requireAdmin(req, res, next) {
if (!req.user) return res.status(401).json({ error: "Unauthenticated" });
if (req.user.role !== "admin") return res.status(403).json({ error: "Forbidden" });
next();
}


export function cookieName() { return COOKIE_NAME; }