import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { API } from "../lib/api";
import { getCart, clearCart } from "../lib/cart";
import "./Checkout.css";

const MAD = (n) =>
  new Intl.NumberFormat("fr-MA", {
    style: "currency",
    currency: "MAD",
    maximumFractionDigits: 0,
  }).format(Number(n) || 0);


const MAX_LEN = { name: 60, phone: 20, city: 80, address: 160, note: 500 };

const REGEX_NAME   = /^[A-Za-zÀ-ÖØ-öø-ÿ' -]{2,60}$/;        // lettres, espaces, ', -
const REGEX_PHONE  = /^[0-9+() \-]{8,20}$/;                 // tel permissif
const REGEX_CITY   = /^[A-Za-zÀ-ÖØ-öø-ÿ' .\-]{2,80}$/;      // ville
const REGEX_ADDR   = /^[A-Za-zÀ-ÖØ-öø-ÿ0-9'.,/()#\- ]{5,160}$/; // adresse

function stripTags(s = "") {
  return s
    .replace(/<[^>]*>/g, "")                // enlève balises HTML
    .replace(/javascript:/gi, "")           // évite "javascript:" URLs
    .replace(/data:text\/html/gi, "");      // évite payloads data:
}

function sanitizeInput(value = "", field) {
  let v = value.normalize("NFKC");
  v = v.replace(/[\u0000-\u001F\u007F]/g, ""); // suppr. caractères de contrôle
  v = stripTags(v).trim().replace(/\s+/g, " ");
  const lim =
    field === "firstName" || field === "lastName" ? MAX_LEN.name :
    field === "phone" ? MAX_LEN.phone :
    field === "city" ? MAX_LEN.city :
    field === "address" ? MAX_LEN.address :
    field === "note" ? MAX_LEN.note : 120;
  if (v.length > lim) v = v.slice(0, lim);
  return v;
}


export default function Checkout() {
  const nav = useNavigate();
  const items = useMemo(() => getCart(), []);

  // ---- store settings (loaded from /settings) ----
  const [settings, setSettings] = useState(null);
  const isBlocked = !!settings?.checkoutBlocked;
  const minOrderAmount = Number(settings?.minOrderAmount || 0);
  const shopOpen = settings?.shopOpen !== false; // default true
  const bannerEnabled = !!settings?.bannerEnabled && !!settings?.bannerText?.trim();
  const bannerText = settings?.bannerText || "";

  useEffect(() => {
    let cancel = false;
    (async () => {
      try {
        const res = await fetch(`${API}/settings`, { credentials: "include" });
        const data = await res.json().catch(() => ({}));
        const s = data?.settings || data || {};
        if (!cancel) setSettings(s);
      } catch {
        // ignore — checkout still works with defaults
      }
    })();
    return () => {
      cancel = true;
    };
  }, []);

  // ---- prices ----
  const subtotal = items.reduce(
    (s, it) => s + Number(it.price || 0) * Number(it.qty || 1),
    0
  );
  const shipping = 0; // COD shipping rule for now
  const total = subtotal + shipping;
  const underMin = minOrderAmount > 0 && total < minOrderAmount;

  // ---- form ----
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    address: "",
    city: "",
    note: "",
  });
  const [err, setErr] = useState("");
  const [ok, setOk] = useState(null);
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState({});

  function onChange(e) {
    const { name, value } = e.target;
    const clean = sanitizeInput(value, name);
    setForm((f) => ({ ...f, [name]: clean }));
  }

  function onBlur(e) {
    setTouched((t) => ({ ...t, [e.target.name]: true }));
  }

  const fieldError = {
    firstName:
      touched.firstName && (
        !form.firstName ? "Obligatoire" :
        !REGEX_NAME.test(form.firstName) ? "Prénom invalide" : ""
      ) || "",
    lastName:
      touched.lastName && (
        !form.lastName ? "Obligatoire" :
        !REGEX_NAME.test(form.lastName) ? "Nom invalide" : ""
      ) || "",
    phone:
      touched.phone && (
        !REGEX_PHONE.test(form.phone || "") ? "Numéro invalide" : ""
      ) || "",
    city:
      touched.city && form.city && !REGEX_CITY.test(form.city) ? "Ville invalide" : "",
    address:
      touched.address && form.address && !REGEX_ADDR.test(form.address) ? "Adresse invalide" : "",
    note:
      touched.note && form.note && /<[^>]*>/.test(form.note) ? "Le champ ne doit pas contenir de balises" : "",
  };


  function normalize(it, i) {
    const id = it.id ?? it.productId ?? it._id ?? `idx-${i}`;
    const qty = Number(it.qty ?? it.quantity ?? 1) || 1;
    const price = Number(it.price ?? it.unitPrice ?? 0) || 0;
    const name = it.name ?? it.title ?? `item-${id}`;
    const size = it.size ?? it.selectedSize ?? it.variant?.size ?? null;
    const color = it.color ?? it.selectedColor ?? it.variant?.color ?? null;
    return { id: String(id), name: String(name), price, qty, size, color };
  }

  async function submitOrder(e) {
    e.preventDefault();
    setErr("");

    if (isBlocked) {
      setErr("Checkout indisponible pour le moment.");
      return;
    }
    if (underMin) {
      setErr(`Montant minimum de commande: ${minOrderAmount.toFixed(0)} MAD.`);
      return;
    }
    if (!items.length) {
      setErr("Votre panier est vide.");
      return;
    }
    if (
      !form.firstName ||
      !form.lastName ||
      !/^[0-9\s+()-]{8,}$/.test(form.phone || "")
    ) {
      setTouched({ firstName: true, lastName: true, phone: true });
      setErr("Veuillez remplir les champs obligatoires.");
      return;
    }
        // Dernière barrière anti-XSS côté client (defense-in-depth)
    const guarded = Object.fromEntries(
      Object.entries(form).map(([k, v]) => [k, sanitizeInput(v, k)])
    );

    // (Optionnel) Refus si pattern invalide (évite requêtes inutiles)
    if (!REGEX_NAME.test(guarded.firstName) || !REGEX_NAME.test(guarded.lastName) || !REGEX_PHONE.test(guarded.phone)) {
      setErr("Veuillez corriger les champs invalides.");
      return;
    }


    setLoading(true);
    try {
      const res = await fetch(`${API}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: form,
          items: items.map(normalize),
          paymentMethod: "COD",
        }),
      });
      if (!res.ok)
        throw new Error(
          (await res.json().catch(() => ({}))).error || res.statusText
        );
      const data = await res.json();
      setOk(data.order);
      clearCart();
    } catch (e2) {
      setErr(e2.message || "Échec de l’envoi de la commande.");
    } finally {
      setLoading(false);
    }
  }

  // Success screen
  if (ok) {
    return (
      <div className="checkout-page">
        <div className="co-success co-card co-fade">
          <div className="co-success-icon">✓</div>
          <h1>Merci !</h1>
          <p>
            Votre commande a été enregistrée. Numéro :{" "}
            <b className="co-code">{ok.id.slice(0, 8)}</b>
          </p>
          <p className="co-muted">
            Nous vous contacterons par téléphone pour confirmer.
          </p>
          <div className="co-actions">
            <button className="co-btn co-primary" onClick={() => nav("/shop")}>
              Continuer vos achats
            </button>
            <Link className="co-btn co-ghost" to="/">
              Accueil
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Blocked checkout screen
  if (isBlocked) {
    return (
      <div className="checkout-page">
        <div className="co-card co-empty co-fade">
          <h2>Checkout indisponible</h2>
          <p className="co-muted">
            Les commandes sont temporairement suspendues. Merci de réessayer
            plus tard.
          </p>
          <Link className="co-btn co-primary" to="/shop">
            Voir la boutique
          </Link>
        </div>
      </div>
    );
  }

  // Empty cart state
  if (!items.length) {
    return (
      <div className="checkout-page">
        <div className="co-card co-empty co-fade">
          <h2>Votre panier est vide</h2>
          <p className="co-muted">
            Ajoutez des produits avant de passer au paiement.
          </p>
          <Link className="co-btn co-primary" to="/shop">
            Voir la boutique
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="checkout-page">
      {/* Optional announcement banner */}
      {bannerEnabled && (
        <div
          className="co-alert"
          style={{
            marginBottom: 12,
            textAlign: "center",
            fontWeight: 600,
          }}
        >
          {bannerText}
        </div>
      )}

      {/* Soft “closed” notice if shopOpen is false (does NOT block checkout by itself) */}
      {!shopOpen && (
        <div className="co-alert" style={{ marginBottom: 12 }}>
          La boutique est momentanément fermée — les délais de traitement peuvent être affectés.
        </div>
      )}

      <div className="co-grid">
        <section className="co-left co-fade">
          <h1 className="co-title">Checkout</h1>
          {err && <div className="co-alert">{err}</div>}

          <form className="co-form" onSubmit={submitOrder}>
            <div
              className={`co-field ${
                fieldError.firstName ? "has-error" : ""
              }`}
            >
              <label>Prénom*</label>
              <input
                name="firstName"
                value={form.firstName}
                onChange={onChange}
                onBlur={onBlur}
                autoComplete="given-name"
              />
              {fieldError.firstName && (
                <span className="co-error">{fieldError.firstName}</span>
              )}
            </div>

            <div
              className={`co-field ${fieldError.lastName ? "has-error" : ""}`}
            >
              <label>Nom*</label>
              <input
                name="lastName"
                value={form.lastName}
                onChange={onChange}
                onBlur={onBlur}
                autoComplete="family-name"
              />
              {fieldError.lastName && (
                <span className="co-error">{fieldError.lastName}</span>
              )}
            </div>

            <div
              className={`co-field ${fieldError.phone ? "has-error" : ""}`}
            >
              <label>Téléphone*</label>
              <input
                name="phone"
                value={form.phone}
                onChange={onChange}
                onBlur={onBlur}
                inputMode="tel"
                placeholder="06 12 34 56 78"
                autoComplete="tel"
              />
              {fieldError.phone && (
                <span className="co-error">{fieldError.phone}</span>
              )}
            </div>

            <div className="co-field">
              <label>Ville</label>
              <input name="city" value={form.city} onChange={onChange} />
            </div>

            <div className="co-field co-span-2">
              <label>Adresse</label>
              <input
                name="address"
                value={form.address}
                onChange={onChange}
                autoComplete="street-address"
              />
            </div>

            <div className="co-field co-span-2">
              <label>Note</label>
              <textarea
                name="note"
                value={form.note}
                onChange={onChange}
                rows={3}
              />
            </div>

            {/* Payment method */}
            <div className="co-span-2">
              <div className="co-card co-pay">
                <div className="co-radios">
                  <label className="co-radio">
                    <input type="radio" name="pm" checked readOnly />
                    <span>Cash on Delivery</span>
                  </label>
                  <label
                    className="co-radio co-disabled"
                    title="Bientôt disponible"
                  >
                    <input type="radio" name="pm" disabled />
                    <span>Virement (bientôt)</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="co-span-2 co-actions">
              <button
                type="submit"
                className={`co-btn co-primary ${loading ? "is-loading" : ""}`}
                disabled={loading || underMin}
              >
                <span className="co-btn-label">
                  {loading ? "Envoi…" : "Confirmer la commande"}
                </span>
                <span className="co-spinner" />
              </button>
              <Link to="/cart" className="co-btn co-ghost">
                Retour au panier
              </Link>
            </div>
          </form>
        </section>

        <aside className="co-right co-card co-sticky co-fade">
          <div className="co-summary-title">Résumé</div>
          <div className="co-items">
            {items.map((it, i) => (
              <div key={i} className="co-item">
                <div className="co-item-name">
                  {it.name} {it.size ? `(Taille ${it.size})` : ""} ×{" "}
                  {it.qty || 1}
                </div>
                <div className="co-item-price">
                  {MAD((it.price || 0) * (it.qty || 1))}
                </div>
              </div>
            ))}
          </div>
          <hr className="co-sep" />
          <div className="co-row">
            <span>Sous-total</span>
            <span>{MAD(subtotal)}</span>
          </div>
          <div className="co-row">
            <span>Livraison</span>
            <span>{MAD(shipping)}</span>
          </div>
          <div className="co-row co-total">
            <span>Total</span>
            <span>{MAD(total)}</span>
          </div>

          {underMin && (
            <div className="co-row">
              <span className="co-muted">
                Minimum requis: {MAD(minOrderAmount)} — ajoutez des articles
                pour continuer.
              </span>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
