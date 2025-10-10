import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./Home.css";

/* ---------- utilitaires ---------- */
const MAD = (n) =>
  new Intl.NumberFormat("fr-MA", {
    style: "currency",
    currency: "MAD",
    maximumFractionDigits: 0,
  }).format(Number(n) || 0);

const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, val) {
    localStorage.setItem(key, JSON.stringify(val));
  },
};

/* ---------- En-tête ---------- */
function Header({ cartCount, onOpenCart, onOpenMenu }) {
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

        {/* Navigation bureau */}
        <nav className="nav-links">
          <Link to="/" aria-current="page">Accueil</Link>
          <Link to="/shop">Boutique</Link>
          <Link to="/wishlist" reloadDocument>Wishlist</Link>
          {/* <Link to="/collection">Collection</Link> */}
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

/* ---------- Page ---------- */
export default function Home() {
  const navigate = useNavigate();

  const [cartOpen, setCartOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [cartItems, setCartItems] = useState(() => store.get("cart", []));

  const cartCount = useMemo(
    () => cartItems.reduce((n, i) => n + (i.qty || 1), 0),
    [cartItems]
  );
  const subtotal = useMemo(
    () => cartItems.reduce((s, i) => s + (i.price || 0) * (i.qty || 1), 0),
    [cartItems]
  );

  useEffect(() => { store.set("cart", cartItems); }, [cartItems]);

  useEffect(() => {
    const anyOpen = cartOpen || menuOpen;
    document.body.style.overflow = anyOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [cartOpen, menuOpen]);

  const inc = (id) =>
    setCartItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, qty: Math.min((i.qty || 1) + 1, 999) } : i))
    );
  const dec = (id) =>
    setCartItems((prev) =>
      prev
        .map((i) => (i.id === id ? { ...i, qty: Math.max((i.qty || 1) - 1, 1) } : i))
        .filter((i) => (i.qty || 1) > 0)
    );
  const remove = (id) => setCartItems((prev) => prev.filter((i) => i.id !== id));
  const clear = () => setCartItems([]);

  const closeAll = () => { setCartOpen(false); setMenuOpen(false); };

  return (
    <div className="home-page">
      <Header
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        onOpenMenu={() => setMenuOpen(true)}
      />

      {/* HERO */}
      <section className="hero">
        <div className="hero-overlay">
          <div className="hero-card">
            <p className="small-heading">MODE CRÉATEUR</p>
            <h1>Votre style du quotidien.</h1>
            <p className="subtext">
              MyBrand est votre destination pour des vêtements élégants et confortables pour toutes les occasions.
            </p>
            <div className="hero-buttons">
              <Link className="btn primary" to="/shop">Découvrir la boutique</Link>
              <Link className="btn" to="/about" reloadDocument>À propos</Link>
            </div>
          </div>
        </div>
      </section>

      {/* Catégories en vedette */}
      <section className="featured">
        <div className="container">
          <h2>Catégories mises en avant</h2>
          <div className="cats">
            {[
              { label: "Robe", src: "src/assets/robe.jpg" },
              { label: "Pijamas", src: "src/assets/pijama.jpg" },
              { label: "Jelaba Sport", src: "src/assets/jelaba.webp" },
              { label: "Jelaba Traditionnel", src: "src/assets/jelaba.webp" },
              { label: "Qaftan", src: "src/assets/qaftan.webp" },
              { label: "Tablier Cuisine", src: "src/assets/tablier.jpg" },
            ].map((c) => (
              <Link to="/shop" className="cat" key={c.label}>
                <img src={c.src} alt={c.label} loading="lazy" />
                <span>{c.label}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Meilleures ventes
      <section className="bests">
        <div className="container">
          <h2>Meilleures ventes</h2>
          <div className="best-grid">
            <Link to="/product/p1" className="best-card">
              <img src="src/assets/product1.jpg" alt="Robe élégante" loading="lazy" />
              <div className="best-info">
                <h3>Robe élégante</h3>
                <p>{MAD(450)}</p>
              </div>
            </Link>
            <Link to="/product/p2" className="best-card">
              <img src="src/assets/product2.jpg" alt="Robe élégante" loading="lazy" />
              <div className="best-info">
                <h3>Robe élégante</h3>
                <p>{MAD(450)}</p>
              </div>
            </Link>
          </div>
        </div>
      </section> */}

      {/* Bouton WhatsApp */}
      <a
        href="https://wa.me/212600000000"
        target="_blank"
        rel="noreferrer"
        className="whatsapp-float"
        aria-label="Contactez-nous sur WhatsApp"
      >
        <img src="src/assets/whatsapp.png" alt="WhatsApp" />
      </a>

      {/* Overlay partagé */}
      <div
        className={`overlay ${(cartOpen || menuOpen) ? "show" : ""}`}
        onClick={closeAll}
        aria-hidden={!(cartOpen || menuOpen)}
      />

      {/* Tiroir de navigation — sombre, à gauche */}
      <aside
        className={`nav-drawer left dark ${menuOpen ? "open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Menu de navigation"
      >
        <div className="nav-header">
          <button
            className="icon-btn close-btn"
            onClick={() => setMenuOpen(false)}
            aria-label="Fermer le menu"
            type="button"
          >
            ✕
          </button>
        </div>
        <div>
          <nav className="menu-list" onClick={() => setMenuOpen(false)}>
            <Link to="/">Accueil</Link>
            <Link to="/shop">Boutique</Link>
            <Link to="/wishlist" reloadDocument>Wishlist</Link>
            {/* <Link to="/collection">Collection</Link> */}
            <Link to="/about" reloadDocument>À propos</Link>
            <Link to="/contact" reloadDocument>Contact</Link>
          </nav>
        </div>
      </aside>

      {/* Tiroir panier (droite) */}
      <aside
        className={`cart-drawer ${cartOpen ? "open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Panier"
      >
        <div className="cart-header">
          <strong>Mon panier</strong>
          <button
            className="icon-btn"
            onClick={() => setCartOpen(false)}
            aria-label="Fermer le panier"
          >
            ✕
          </button>
        </div>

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
                <li key={item.id} className="cart-line">
                  <img
                    src={item.image || item.img || ""}
                    alt={item.name}
                    className="cart-thumb"
                  />
                  <div className="cart-info">
                    <div className="cart-name">{item.name}</div>
                    <div className="cart-price">{MAD(item.price)}</div>
                    <div className="qty-row">
                      <button className="qty-btn" onClick={() => dec(item.id)} type="button" aria-label="Diminuer la quantité">−</button>
                      <span className="qty">{item.qty || 1}</span>
                      <button className="qty-btn" onClick={() => inc(item.id)} type="button" aria-label="Augmenter la quantité">+</button>
                    </div>
                  </div>
                  <div className="cart-line-actions">
                    <button className="icon-btn" onClick={() => remove(item.id)} type="button" aria-label="Retirer l’article">🗑</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="cart-footer">
          <div className="cart-row">
            <span>Sous-total</span><strong>{MAD(subtotal)}</strong>
          </div>
          <div className="cart-row note">Frais de port et taxes calculés au paiement.</div>
          <div className="cart-actions">
            <button className="btn" onClick={clear} disabled={!cartItems.length} type="button">Vider le panier</button>
            <button className="btn" onClick={() => { setCartOpen(false); navigate("/cart"); }} disabled={!cartItems.length} type="button">Voir le panier</button>
            <button className="btn primary" onClick={() => { setCartOpen(false); navigate("/checkout"); }} disabled={!cartItems.length} type="button">Paiement</button>
          </div>
        </div>
      </aside>
    </div>
  );
}
