// src/pages/About.jsx
import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./About.css"; // garder vos styles existants pour hero, story, footer, etc.

const store = {
  get(k, f) {
    try {
      const v = localStorage.getItem(k);
      return v ? JSON.parse(v) : f;
    } catch {
      return f;
    }
  },
  set(k, v) {
    localStorage.setItem(k, JSON.stringify(v));
  },
};

/* ---------- En-tête (même structure/style que dans Home.jsx) ---------- */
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

        <Link to="/" className="brand" aria-label="Accueil MyBrand">MyBrand</Link>

        {/* Navigation bureau */}
        <nav className="nav-links">
          <Link to="/">Accueil</Link>
          <Link to="/shop">Boutique</Link>
          <Link to="/wishlist">Favoris</Link>
          {/* lien SPA pour éviter /about.html */}
          <Link to="/about" aria-current="page">À propos</Link>
          <Link to="/contact">Contact</Link>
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
export default function About() {
  const navigate = useNavigate();

  // menu + blocage du défilement (même comportement que Shop/Product)
  const [menuOpen, setMenuOpen] = useState(false);

  // compteur d’articles simple depuis localStorage
  const cartItems = store.get("cart", []);
  const cartCount = useMemo(
    () => cartItems.reduce((n, i) => n + (i.qty || 1), 0),
    [cartItems]
  );

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [menuOpen]);

  const closeAll = () => setMenuOpen(false);

  return (
    <div className="about-page">
      {/* En-tête (comportement identique) */}
      <Header
        cartCount={cartCount}
        onOpenCart={() => navigate("/cart")}
        onOpenMenu={() => setMenuOpen(true)}
      />

      {/* Icône WhatsApp flottante */}
      <a
        href="https://wa.me/212600000000"
        target="_blank"
        rel="noreferrer"
        className="whatsapp-float"
        aria-label="Nous contacter sur WhatsApp"
      >
        <img src="src/assets/whatsapp.png" alt="WhatsApp" />
      </a>

      {/* Section Héros */}
      <section className="hero-image">
        <div className="hero-text">
          <p className="subheading">À propos</p>
          <h1>NOTRE HISTOIRE</h1>
        </div>
      </section>

      {/* Histoire */}
      <section className="story container">
        <h2>DÉCOUVREZ MyBrand</h2>
        <p>
          Depuis le tout début, notre équipe se consacre à l&apos;autonomisation des femmes —
          jusqu&apos;à présent, localement. Créée par des femmes, Marwa vous offre le meilleur
          de la mode féminine sans compromis sur l&apos;éthique. Nos vêtements sont
          fabriqués localement au Maroc, créant des emplois pour notre communauté.
          Nous rêvons d&apos;autonomiser toutes les femmes en partageant une partie de notre collection avec le monde.
        </p>
        <p>
          En tant que femmes, notre instinct naturellement bienveillant nous a donné une passion
          pour l&apos;inclusivité. Nos vêtements ne sont pas limités à un certain âge, une taille
          ou une gamme de prix. La mode est pour tout le monde — et Marwa s&apos;efforce de refléter cela.
        </p>
        <p className="quote">Créé avec Amour et Passion</p>
      </section>

      {/* Fond gris + tiroir de navigation gauche (identique à Shop/Product) */}
      <div
        className={`overlay ${menuOpen ? "show" : ""}`}
        onClick={closeAll}
        aria-hidden={!menuOpen}
      />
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
        <nav className="menu-list" onClick={() => setMenuOpen(false)}>
          <Link to="/">Accueil</Link>
          <Link to="/shop">Boutique</Link>
          <Link to="/wishlist">Favoris</Link>
          <Link to="/about">À propos</Link>
          <Link to="/contact">Contact</Link>
        </nav>
      </aside>
    </div>
  );
}
