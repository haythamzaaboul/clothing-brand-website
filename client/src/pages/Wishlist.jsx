import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./Shop.css";       // styles de l’en-tête / panier / menu
import "./Wishlist.css";   // styles de la page favoris

/* Stockage local simple */
const store = {
  get(k, f) {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; }
    catch { return f; }
  },
  set(k, v) {
    localStorage.setItem(k, JSON.stringify(v));
  },
};

/* Normaliser les chemins d’images pour /public */
function normalizeAssetPath(u) {
  if (!u || typeof u !== "string") return "";
  const s = u.trim().replace(/\\/g, "/");
  if (/^(?:https?:)?\/\//.test(s) || /^data:/.test(s)) return s;
  {
    const m = s.match(/^src\/(?:assets|images)\/(.+)$/);
    if (m) return `${import.meta.env.BASE_URL}assets/${m[1]}`;
  }
  {
    const m = s.match(/^(?:\.\/|\/)?(?:assets|images)\/(.+)$/);
    if (m) return `${import.meta.env.BASE_URL}assets/${m[1]}`;
  }
  return `${import.meta.env.BASE_URL}${s.replace(/^\.?\//, "")}`;
}

/* Formateur de devise (dirham marocain en français) */
function useMAD() {
  return useMemo(
    () => (n) =>
      new Intl.NumberFormat("fr-MA", {
        style: "currency",
        currency: "MAD",
        maximumFractionDigits: 0,
      }).format(Number(n) || 0),
    []
  );
}

/* ====== En-tête (FR) ====== */
function Header({ cartCount, wishCount, onOpenCart, onOpenMenu }) {
  return (
    <header className="site-header" role="banner">
      <div className="header-row container">
        <button
          className="hamburger"
          aria-label="Ouvrir le menu"
          type="button"
          onClick={onOpenMenu}
        >
          <span></span><span></span>
        </button>

        <Link to="/" className="brand" aria-label="Accueil MyBrand">
          MyBrand
        </Link>

        {/* Liens bureau */}
        <nav className="nav-links">
          <Link to="/">Accueil</Link>
          <Link to="/shop">Boutique</Link>
          <Link to="/about" reloadDocument>À propos</Link>
          <Link to="/contact" reloadDocument>Contact</Link>
        </nav>

        <div className="header-actions">
          <button
            type="button"
            className="icon-btn cart-btn"
            aria-label="Ouvrir le panier"
            onClick={onOpenCart}
          >
            <span role="img" aria-label="panier">🛒</span>
            <span className="bubble" aria-hidden>{cartCount}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

/* =======================
   Page Favoris
======================= */
export default function Wishlist() {
  const navigate = useNavigate();
  const MAD = useMAD();

  // Interface en français
  useEffect(() => {
    document.documentElement.lang = "fr";
    document.documentElement.dir = "ltr";
  }, []);

  // États favoris / panier
  const [items, setItems] = useState(() => store.get("wishlist", []));
  const [cartOpen, setCartOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [cartItems, setCartItems] = useState(() => store.get("cart", []));

  // Sync localStorage
  useEffect(() => { store.set("wishlist", items); }, [items]);
  useEffect(() => { store.set("cart", cartItems); }, [cartItems]);

  // Bloquer le scroll quand un tiroir est ouvert
  useEffect(() => {
    const anyOpen = cartOpen || menuOpen;
    document.body.style.overflow = anyOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [cartOpen, menuOpen]);

  const wishCount = items.length;
  const cartCount = useMemo(
    () => cartItems.reduce((n, i) => n + (i.qty || 1), 0),
    [cartItems]
  );

  // Toast simple
  const [toast, setToast] = useState("");
  const ping = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 1200);
  };

  // Actions favoris
  function removeOne(id) {
    setItems((prev) => prev.filter((i) => i.id !== id));
    ping("Retiré des favoris");
  }
  function clearAll() {
    setItems([]);
    ping("Favoris vidés");
  }
  function addToCart(it) {
    setCartItems((prev) => {
      const next = prev.map((x) => ({ ...x }));
      const idx = next.findIndex((c) => c.id === it.id);
      if (idx > -1) {
        next[idx].qty = Math.min((next[idx].qty || 1) + 1, 999);
      } else {
        next.push({
          id: it.id,
          name: it.name,
          price: Number(it.price) || 0,
          qty: 1,
          image: normalizeAssetPath(it.image || ""),
        });
      }
      return next;
    });
    ping("Ajouté au panier");
  }

  const subtotal = useMemo(
    () => cartItems.reduce((s, i) => s + (i.price || 0) * (i.qty || 1), 0),
    [cartItems]
  );

  const closeAll = () => { setCartOpen(false); setMenuOpen(false); };

  return (
    <>
      <div className="wishlist-page container" dir="ltr" lang="fr">
        {/* En-tête */}
        <Header
          cartCount={cartCount}
          wishCount={wishCount}
          onOpenCart={() => setCartOpen(true)}
          onOpenMenu={() => setMenuOpen(true)}
        />

        {/* Bandeau & actions */}
        <header className="wl-header">
          <div className="wl-actions">
            <div className="spacer" />
            {wishCount > 0 && (
              <>
                <button className="btn" onClick={clearAll} type="button">
                  Tout effacer
                </button>

              </>
            )}
          </div>
        </header>

        {/* Contenu favoris */}
        {wishCount === 0 ? (
          <div className="wl-empty">
            <p>Votre liste d’envies est vide.</p>
            <Link to="/shop" className="btn">Parcourir les produits</Link>
          </div>
        ) : (
          <div className="wl-grid">
            {items.map((it) => (
              <article key={it.id} className="wl-card">
                <Link to={`/product/${it.id}`} className="wl-media" aria-label={it.name}>
                  <img src={normalizeAssetPath(it.image || "")} alt={it.name} loading="lazy" />
                </Link>

                <div className="wl-body">
                  <Link to={`/product/${it.id}`} className="wl-title">
                    {it.name}
                  </Link>
                  <div className="wl-price">{MAD(it.price)}</div>

                  <div className="wl-btns">
                    <button className="btn" type="button" onClick={() => removeOne(it.id)}>
                      Retirer
                    </button>
                    <button className="btn primary" type="button" onClick={() => addToCart(it)}>
                      Ajouter au panier
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Bouton WhatsApp (optionnel) */}
      <a
        href="https://wa.me/212600000000"
        target="_blank"
        rel="noreferrer"
        className="whatsapp-float"
        aria-label="Contactez-nous sur WhatsApp"
      >
        <img src={normalizeAssetPath("src/assets/whatsapp.png")} alt="WhatsApp" />
      </a>

      {/* Overlay — visible pour menu / panier */}
      <div
        className={`overlay ${(cartOpen || menuOpen) ? "show" : ""}`}
        onClick={closeAll}
        aria-hidden={!(cartOpen || menuOpen)}
      />

      {/* Tiroir de navigation (gauche, sombre) */}
      <aside
        className={`nav-drawer left dark ${menuOpen ? "open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Menu de navigation"
      >
        <div>
          <nav className="menu-list" onClick={() => setMenuOpen(false)}>
            <Link to="/">Accueil</Link>
            <Link to="/shop">Boutique</Link>
            <Link to="/about" reloadDocument>À propos</Link>
            <Link to="/contact" reloadDocument>Contact</Link>
          </nav>
        </div>
      </aside>

      {/* Tiroir panier */}
      <aside
        className={`cart-drawer ${cartOpen ? "open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Panier"
      >
        <header className="cart-header">
          <h3>Mon panier</h3>
          <button
            className="icon-btn"
            onClick={() => setCartOpen(false)}
            aria-label="Fermer le panier"
            type="button"
          >
            ✕
          </button>
        </header>

        <div className="cart-body">
          {cartItems.length === 0 ? (
            <div className="cart-empty">
              Votre panier est vide.
              <button
                className="btn linklike"
                onClick={() => setCartOpen(false)}
                type="button"
              >
                Continuer vos achats
              </button>
            </div>
          ) : (
            <ul className="cart-list">
              {cartItems.map((item) => (
                <CartLine
                  key={item.id}
                  item={item}
                  setCartItems={setCartItems}
                />
              ))}
            </ul>
          )}
        </div>

        <footer className="cart-footer">
          <div className="cart-row">
            <span>Sous-total</span>
            <strong>{MAD(subtotal)}</strong>
          </div>
          <div className="cart-row note">
            Frais de port et taxes calculés au paiement.
          </div>

          <div className="cart-actions">
            <button
              className="btn"
              onClick={() => setCartItems([])}
              disabled={!cartItems.length}
              type="button"
            >
              Vider le panier
            </button>
            <button
              className="btn"
              onClick={() => {
                setCartOpen(false);
                navigate("/cart");
              }}
              disabled={!cartItems.length}
              type="button"
            >
              Voir le panier
            </button>
            <button
              className="btn primary"
              disabled={!cartItems.length}
              onClick={() => {
                setCartOpen(false);
                navigate("/checkout");
              }}
              type="button"
            >
              Paiement
            </button>
          </div>
        </footer>
      </aside>

      {/* Toast */}
      <div className={`wl-toast ${toast ? "show" : ""}`} role="status" aria-live="polite">
        {toast}
      </div>
    </>
  );
}

/* Élément de ligne du panier (+ et -) */
function CartLine({ item, setCartItems }) {
  const MAD = useMAD();
  const inc = () =>
    setCartItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, qty: Math.min((i.qty || 1) + 1, 999) } : i))
    );
  const dec = () =>
    setCartItems((prev) =>
      prev
        .map((i) => (i.id === item.id ? { ...i, qty: Math.max((i.qty || 1) - 1, 1) } : i))
        .filter((i) => (i.qty || 1) > 0)
    );
  const remove = () =>
    setCartItems((prev) => prev.filter((i) => i.id !== item.id));

  return (
    <li className="cart-line">
      <img src={item.image || ""} alt={item.name} className="cart-thumb" />
      <div className="cart-info">
        <div className="cart-name">{item.name}</div>
        <div className="cart-price">{MAD(item.price)}</div>
        <div className="qty-row">
          <button className="qty-btn" onClick={dec} aria-label={`Diminuer la quantité de ${item.name}`} type="button">−</button>
          <span className="qty">{item.qty || 1}</span>
          <button className="qty-btn" onClick={inc} aria-label={`Augmenter la quantité de ${item.name}`} type="button">+</button>
        </div>
      </div>
      <div className="cart-line-actions">
        <button className="icon-btn" onClick={remove} aria-label={`Retirer ${item.name}`} type="button">🗑</button>
      </div>
    </li>
  );
}
