// test-smtp.js
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import nodemailer from "nodemailer";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// charge le .env du dossier server
dotenv.config({ path: path.join(__dirname, ".env") });

const host = process.env.SMTP_HOST;
const port = Number(process.env.SMTP_PORT);
const secure = String(process.env.SMTP_SECURE).toLowerCase() === "true";
const user = process.env.SMTP_USER;
const pass = process.env.SMTP_PASS;
const to = process.env.TO_EMAIL || user;

console.log("Using SMTP:", { host, port, secure, user, to });

const transporter = nodemailer.createTransport({
  host,
  port,
  secure, // true=465, false=587
  auth: { user, pass },
});

try {
  // 1) Vérifie la connexion
  await transporter.verify();
  console.log("✅ SMTP verify OK");

  // 2) Envoie un mail de test
  const info = await transporter.sendMail({
    from: `"Contact Test" <${user}>`,
    to,
    subject: "Test SMTP via test-smtp.js",
    text: "Hello Haytham ! Si tu vois ce message, le SMTP marche ✅",
  });

  console.log("✅ Mail sent:", info.messageId);
} catch (err) {
  console.error("❌ SMTP error:", err?.code || err?.responseCode, err?.message);
  if (err?.response) console.error("Details:", err.response);
  process.exit(1);
}
