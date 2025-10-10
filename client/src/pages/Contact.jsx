import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import "./Contact.css";

const API = import.meta.env.VITE_API || "http://localhost:4000";

export default function Contact() {
  const [navOpen, setNavOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [status, setStatus] = useState({ sending: false, ok: null, msg: "" });
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    subject: "",
    message: "",
  });

  const statusRef = useRef(null);

  // Empêcher le défilement de la page quand un tiroir est ouvert
  useEffect(() => {
    const body = document.body;
    body.style.overflow = navOpen || cartOpen ? "hidden" : "";
    return () => (body.style.overflow = "");
  }, [navOpen, cartOpen]);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
  };

  const validate = () => {
    if (!form.name.trim()) return "Veuillez entrer votre nom.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      return "Veuillez entrer un email valide.";
    if (!form.message.trim()) return "Veuillez écrire un message.";
    return "";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validate();
    if (err) {
      setStatus({ sending: false, ok: false, msg: err });
      requestAnimationFrame(() =>
        statusRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
      );
      return;
    }

    try {
      setStatus({ sending: true, ok: null, msg: "" });

      const res = await fetch(`${API}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      let data = {};
      try {
        data = await res.json();
      } catch {
        // ignore erreur de parsing
      }

      if (!res.ok || data?.ok === false) {
        const msg = data?.msg || "Échec de l’envoi du message.";
        throw new Error(msg);
      }

      setStatus({
        sending: false,
        ok: true,
        msg: data?.msg || "Message envoyé avec succès.",
      });
      setForm({ name: "", email: "", phone: "", subject: "", message: "" });
    } catch (e2) {
      setStatus({
        sending: false,
        ok: false,
        msg: e2?.message || "Erreur réseau. Veuillez réessayer.",
      });
    } finally {
      requestAnimationFrame(() =>
        statusRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
      );
    }
  };

  const closeAllDrawers = () => {
    setNavOpen(false);
    setCartOpen(false);
  };

  return (
    <div className="contact-page">
      {/* ===== En-tête (même structure que la page d’accueil) ===== */}
      <header className="site-header">
        <div className="header-row">
          {/* Menu hamburger (affiché ≤900px) */}
          <button
            aria-label="Ouvrir le menu"
            className="hamburger"
            onClick={() => setNavOpen(true)}
          >
            <span />
            <span />
            <span />
          </button>

          <Link className="brand" to="/">MyBrand</Link>

          {/* Navigation bureau */}
          <nav className="nav-links">
            <NavLink to="/" end>Accueil</NavLink>
            <NavLink to="/shop">Boutique</NavLink>
            <NavLink to="/wishlist">Favoris</NavLink>
            <NavLink to="/about">À propos</NavLink>
            <NavLink to="/contact" aria-current="page">Contact</NavLink>
          </nav>

          {/* Icônes à droite */}
          <div className="header-actions">
            <button
              className="icon-btn cart-btn"
              title="Panier"
              aria-label="Ouvrir le panier"
              onClick={() => setCartOpen(true)}
            >
              🛒
              <span className="bubble">0</span>
            </button>
          </div>
        </div>
      </header>

      {/* Fond gris partagé pour menu/panier */}
      <div
        className={`overlay ${navOpen || cartOpen ? "show" : ""}`}
        onClick={closeAllDrawers}
      />

      {/* Menu latéral gauche */}
      <aside className={`nav-drawer dark ${navOpen ? "open" : ""}`} aria-hidden={!navOpen}>
        <div className="nav-header">
          <span className="nav-title">Menu</span>
          <button className="close-btn" onClick={() => setNavOpen(false)} aria-label="Fermer le menu">✕</button>
        </div>
        <div className="menu-list">
          <Link to="/" onClick={closeAllDrawers}>Accueil</Link>
          <Link to="/shop" onClick={closeAllDrawers}>Boutique</Link>
          <Link to="/about" onClick={closeAllDrawers}>À propos</Link>
          <Link to="/contact" onClick={closeAllDrawers}>Contact</Link>
          <Link to="/wishlist" onClick={closeAllDrawers}>Favoris</Link>
        </div>
      </aside>

      {/* Tiroir du panier */}
      <aside className={`cart-drawer ${cartOpen ? "open" : ""}`} aria-hidden={!cartOpen}>
        <div className="cart-header">
          <strong>Panier</strong>
          <button className="icon-btn" aria-label="Fermer le panier" onClick={() => setCartOpen(false)}>✕</button>
        </div>
        <div className="cart-body">
          <div className="cart-empty">
            <div>Votre panier est vide.</div>
          </div>
        </div>
        <div className="cart-footer">
          <div className="cart-row">
            <span>Total</span>
            <strong>0 MAD</strong>
          </div>
          <div className="cart-actions">
            <button className="qty-btn" onClick={() => setCartOpen(false)}>Continuer</button>
            <button className="qty-btn" disabled>Payer</button>
            <button className="qty-btn" disabled>Vider</button>
          </div>
        </div>
      </aside>

      {/* ===== Section Héros ===== */}
      <section className="contact-hero">
        <div className="container">
          <div className="hero-card">
            <p className="small-heading">PRENEZ CONTACT</p>
            <h1>Nous serions ravis d’avoir de vos nouvelles</h1>
            <p className="subtext">
              Des questions concernant une commande, une taille ou une livraison ? Envoyez-nous un message — notre équipe vous répondra rapidement.
            </p>
          </div>
        </div>
      </section>

      {/* ===== Contenu principal ===== */}
      <main className="container contact-body">
        <div className="contact-grid">
          {/* Formulaire */}
          <section className="contact-card">
            <h2>Envoyez-nous un message</h2>
            <form className="contact-form" onSubmit={handleSubmit} noValidate>
              <div className="form-row two">
                <div className="field">
                  <label htmlFor="name">Nom *</label>
                  <input
                    id="name"
                    name="name"
                    type="text"
                    placeholder="Votre nom"
                    value={form.name}
                    onChange={onChange}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="email">Email *</label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    placeholder="vous@exemple.com"
                    value={form.email}
                    onChange={onChange}
                    required
                  />
                </div>
              </div>

              <div className="form-row two">
                <div className="field">
                  <label htmlFor="phone">Téléphone</label>
                  <input
                    id="phone"
                    name="phone"
                    type="tel"
                    placeholder="+33 6 12 34 56 78"
                    value={form.phone}
                    onChange={onChange}
                  />
                </div>
                <div className="field">
                  <label htmlFor="subject">Sujet</label>
                  <input
                    id="subject"
                    name="subject"
                    type="text"
                    placeholder="Commande #1234, Taille, …"
                    value={form.subject}
                    onChange={onChange}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="field">
                  <label htmlFor="message">Message *</label>
                  <textarea
                    id="message"
                    name="message"
                    rows={6}
                    placeholder="Expliquez-nous comment nous pouvons vous aider…"
                    value={form.message}
                    onChange={onChange}
                    required
                  />
                </div>
              </div>

              {/* Statut / alertes */}
              <div ref={statusRef}>
                {status.ok === false && (
                  <div className="alert error" role="alert">{status.msg}</div>
                )}
                {status.ok === true && (
                  <div className="alert success" role="status">{status.msg}</div>
                )}
              </div>

              <div className="actions">
                <button type="submit" className="btn primary" disabled={status.sending}>
                  {status.sending ? "Envoi en cours…" : "Envoyer le message"}
                </button>
              </div>
            </form>
          </section>

          {/* Informations de contact */}
          <aside className="contact-card info">
            <h2>Informations de contact</h2>

            <div className="info-row">
              <span className="icon" aria-hidden="true">📍</span>
              <div>
                <strong>Adresse</strong>
                <p>Taroudant, Maroc</p>
              </div>
            </div>

            <div className="info-row">
              <span className="icon" aria-hidden="true">✉️</span>
              <div>
                <strong>Email</strong>
                <p><a href="mailto:hello@mybrand.example">hello@mybrand.example</a></p>
              </div>
            </div>

            <div className="info-row">
              <span className="icon" aria-hidden="true">☎️</span>
              <div>
                <strong>Téléphone / WhatsApp</strong>
                <p><a href="tel:+33612345678">+33 6 12 34 56 78</a></p>
              </div>
            </div>

            <div className="info-row">
              <span className="icon" aria-hidden="true">🕒</span>
              <div>
                <strong>Horaires</strong>
                <p>Lun–Sam : 9h00–18h00 (CET)</p>
              </div>
            </div>

            <div className="map-wrap">
              <iframe
                title="MyBrand — Taroudant"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                src="https://www.google.com/maps?q=Taroudant&output=embed"
              />
            </div>
          </aside>
        </div>
      </main>

      {/* Bouton WhatsApp flottant */}
      <a className="whatsapp-float" href="https://wa.me/33612345678" aria-label="Discuter sur WhatsApp">
        <img src="src/assets/whatsapp.png" alt="" />
      </a>
    </div>
  );
}
