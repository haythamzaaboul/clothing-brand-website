import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import "./Product.css";
import { useNavigate } from "react-router-dom";

const API = import.meta.env.VITE_API ?? "http://localhost:4000/api";

/* ----------------- utilitaires ----------------- */
const MAD = (n) =>
  new Intl.NumberFormat("fr-MA", {
    style: "currency",
    currency: "MAD",
    maximumFractionDigits: 0,
  }).format(Number(n) || 0);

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

// normaliser "src/images/..." depuis le JSON pour charger depuis /public
function normalizeMediaPath(u) {
  if (!u) return u;
  if (/^https?:\/\//i.test(u)) return u;
  return "/" + String(u).replace(/^\/?src\//, "");
}
function normalizeProduct(p) {
  if (!p) return p;
  const q = { ...p };
  if (Array.isArray(q.images)) {
    q.images = q.images.map((x) =>
      typeof x === "string" ? normalizeMediaPath(x) : x
    );
  }
  return q;
}
function firstImage(p) {
  const arr = Array.isArray(p?.images) ? p.images : [];
  const url =
    arr.find(
      (x) => typeof x === "string" && !/\.(mp4|webm|mov)$/i.test(x)
    ) || arr[0];
  return url || "";
}
function getSizes(p) {
  if (Array.isArray(p?.sizes) && p.sizes.length) return p.sizes;
  if (Array.isArray(p?.variants))
    return p.variants.map((v) => v.size).filter(Boolean);
  return [];
}
function getStockMap(p) {
  if (p?.stockBySize && typeof p.stockBySize === "object")
    return { ...p.stockBySize };
  if (Array.isArray(p?.variants)) {
    const m = {};
    p.variants.forEach((v) => (m[v.size] = +v.stock || 0));
    return m;
  }
  const m = {};
  getSizes(p).forEach((s) => (m[s] = 99));
  return m;
}

/* ----------------- En-tête (identique à Shop) ----------------- */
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
          <span></span>
          <span></span>
        </button>

        <Link to="/" className="brand" aria-label="Accueil MyBrand">
          MyBrand
        </Link>

        {/* Navigation bureau */}
        <nav className="nav-links">
          <Link to="/">Accueil</Link>
          <Link to="/shop">Boutique</Link>
          {/* <Link to="/collection">Collection</Link> */}
          <Link to="/about" reloadDocument>À propos</Link>
          <Link to="/contact.html" reloadDocument>Contact</Link>
          <Link to="/wishlist" reloadDocument>Favoris</Link>
        </nav>

        <div className="header-actions">
          <button
            type="button"
            className="icon-btn cart-btn"
            aria-label="Ouvrir le panier"
            onClick={onOpenCart}
          >
            <span role="img" aria-label="panier">🛒</span>
            <span className="bubble" aria-hidden>
              {cartCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}

/* ----------------- Page ----------------- */
export default function Product() {
  const { id } = useParams();

  // données
  const [product, setProduct] = useState(null);
  const [allProducts, setAllProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [err, setErr] = useState("");

  // galerie / modale
  const [activeIx, setActiveIx] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  // id sûr (évite les erreurs quand product est nul)
  const getId = (p) => p?.id ?? p?._id ?? null;
  // état local du bouton favoris
  const [wishActive, setWishActive] = useState(false);

  // recalculer l’état quand le produit change
  useEffect(() => {
    const id2 = getId(product);
    if (!id2) {
      setWishActive(false);
      return;
    }
    const inList = store.get("wishlist", []).some((w) => w.id === id2);
    setWishActive(inList);
  }, [product]);

  // taille/quantité
  const [selectedSize, setSelectedSize] = useState(null);
  const [qty, setQty] = useState(1);

  const nav = useNavigate();

  // tiroir panier & badge
  const [cartOpen, setCartOpen] = useState(false);
  const [cartItems, setCartItems] = useState(() => store.get("cart", []));
  const cartCount = useMemo(
    () => cartItems.reduce((n, i) => n + (i.qty || 1), 0),
    [cartItems]
  );

  // toast
  const [toastMsg, setToastMsg] = useState("");
  const toastTimer = useRef(null);

  // persister le panier
  useEffect(() => {
    store.set("cart", cartItems);
  }, [cartItems]);

  useEffect(() => {
    const anyOpen = cartOpen || menuOpen;
    document.body.style.overflow = anyOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [cartOpen, menuOpen]);

  // verrouiller le scroll quand le tiroir est ouvert
  useEffect(() => {
    document.body.style.overflow = cartOpen ? "hidden" : "";
    return () => (document.body.style.overflow = "");
  }, [cartOpen]);

  // charger produit + liste (repli sur /products.json)
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setErr("");

        let p = null;

        // essai API produit
        try {
          const r = await fetch(`${API}/products/${id}`, {
            credentials: "include",
          });
          if (r.ok) p = await r.json();
        } catch {}

        if (!p) {
          // repli vers /products.json
          const r2 = await fetch(`/products.json`);
          const list = (await r2.json()) || [];
          const normalized = list.map(normalizeProduct);
          if (!cancelled) setAllProducts(normalized);
          p = normalized.find((x) => (x.id || x._id) == id);
        } else {
          // récupérer aussi la liste pour "vous aimerez aussi"
          try {
            const r3 = await fetch(`${API}/products`, {
              credentials: "include",
            });
            const d3 = await r3.json();
            const items = Array.isArray(d3?.items)
              ? d3.items
              : Array.isArray(d3)
              ? d3
              : [];
            const normalized = items.map(normalizeProduct);
            if (!cancelled) setAllProducts(normalized);
          } catch {}
        }

        if (!cancelled) {
          if (!p) setErr("Produit introuvable");
          setProduct(normalizeProduct(p));
          setActiveIx(0);
          setSelectedSize(null);
          setQty(1);
        }
      } catch (e) {
        if (!cancelled)
          setErr(e.message || "Échec du chargement du produit");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const stockMap = useMemo(() => getStockMap(product || {}), [product]);
  const sizes = useMemo(() => getSizes(product || {}), [product]);

  const closeAll = () => {
    setCartOpen(false);
    setMenuOpen(false);
  };

  function showToast(msg) {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(""), 1500);
  }

  function addToCart() {
    if (!product) return;
    if (!selectedSize) {
      showToast("Choisissez d’abord une taille");
      return;
    }
    const left = stockMap[selectedSize] ?? 0;
    if (left <= 0) {
      showToast("Cette taille est en rupture de stock");
      return;
    }
    const q = Math.max(1, Math.min(left, qty || 1));
    const id2 = product.id || product._id;

    setCartItems((prev) => {
      const next = prev.map((x) => ({ ...x }));
      const found = next.find(
        (i) => i.id === id2 && i.size === selectedSize
      );
      if (found) found.qty = Math.min(left, (found.qty || 1) + q);
      else
        next.push({
          id: id2,
          name: product.name,
          price: +product.price || 0,
          qty: q,
          image: firstImage(product),
          size: selectedSize,
        });
      return next;
    });
    setCartOpen(true);
    showToast("Ajouté au panier");
  }

  // produits similaires
  const related = useMemo(() => {
    if (!product || !allProducts.length) return [];
    return allProducts
      .filter(
        (p) => (p.id || p._id) !== (product.id || product._id)
      )
      .filter(
        (p) =>
          p.category && product.category && p.category === product.category
      )
      .slice(0, 4);
  }, [product, allProducts]);

  // squelette de page
  if (loading)
    return (
      <div className="product-page">
        <Header
          cartCount={cartCount}
          onOpenCart={() => setCartOpen(true)}
          onOpenMenu={() => setMenuOpen(true)}
        />

        <main className="container" style={{ padding: "30px 16px" }}>
          Chargement…
        </main>
      </div>
    );

  if (err || !product)
    return (
      <div className="product-page">
        <Header
          cartCount={cartCount}
          onOpenCart={() => setCartOpen(true)}
          onOpenMenu={() => setMenuOpen(true)}
        />
        <main className="container" style={{ padding: "30px 16px" }}>
          <div className="text-red">{err || "Produit introuvable."}</div>
          <p>
            <Link to="/shop" className="extra-link">
              ← Retour à la boutique
            </Link>
          </p>
        </main>
      </div>
    );

  const lowStockFlag =
    product.lowStock ||
    Object.values(stockMap).some(
      (n) => (n || 0) > 0 && (n || 0) <= 3
    );

  return (
    <div className="product-page">
      {/* En-tête (identique à Shop) */}
      <Header
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        onOpenMenu={() => setMenuOpen(true)}
      />
      {/* WhatsApp */}
      <a
        href="https://wa.me/212600000000"
        target="_blank"
        rel="noreferrer"
        className="whatsapp-float"
        aria-label="Nous contacter sur WhatsApp"
      >
        <img src="/assets/whatsapp.png" alt="WhatsApp" />
      </a>

      {/* Toast */}
      <div
        className={`toast ${toastMsg ? "show" : ""}`}
        role="status"
        aria-live="polite"
      >
        {toastMsg}
      </div>

      <main className="container product-wrap">
        {/* Gauche : galerie */}
        <div className="left">
          <div className="thumbnails">
            {(product.images || []).map((src, i) => {
              const isVideo = /\.(mp4|webm|mov)$/i.test(src);
              return isVideo ? (
                <video
                  key={i}
                  src={src}
                  className={`thumb ${i === activeIx ? "active" : ""}`}
                  muted
                  loop
                  onClick={() => setActiveIx(i)}
                />
              ) : (
                <img
                  key={i}
                  src={src}
                  alt={product.name}
                  className={`thumb ${i === activeIx ? "active" : ""}`}
                  onClick={() => setActiveIx(i)}
                />
              );
            })}
          </div>

          <div
            className="main-viewport"
            onClick={() => setModalOpen(true)}
          >
            {/\.(mp4|webm|mov)$/i.test(product.images?.[activeIx]) ? (
              <video
                src={product.images?.[activeIx]}
                controls
                className="main-video"
              />
            ) : (
              <img
                src={product.images?.[activeIx]}
                alt={product.name}
                className="main-img"
              />
            )}
          </div>
        </div>

        {/* Droite : détails */}
        <div className="right">
          <div className="title-row">
            <h1 className="p-title">{product.name}</h1>
            {lowStockFlag && (
              <span className="stock-pill amber">Stock faible</span>
            )}
          </div>

          <p className="p-desc">{product.description}</p>

          <div className="price-row">
            <div className="price">{MAD(product.price)}</div>
          </div>

          {product.limitedQty &&
            typeof product.limitedQty.left === "number" &&
            typeof product.limitedQty.total === "number" && (
              <div className="limit-wrap">
                <div className="meter">
                  <span
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(
                          100,
                          (product.limitedQty.left /
                            product.limitedQty.total) *
                            100
                        )
                      )}%`,
                    }}
                  />
                </div>
                <small className="limit-text">
                  Pièces limitées • {product.limitedQty.left}/
                  {product.limitedQty.total} restantes
                </small>
              </div>
            )}

          <div className="sizes">
            <div className="sizes-title">Taille</div>
            <div className="size-options">
              {sizes.map((s) => {
                const left = stockMap[s] ?? 0;
                const disabled = left <= 0;
                const selected = selectedSize === s;
                return (
                  <button
                    key={s}
                    disabled={disabled}
                    className={`size-chip ${selected ? "selected" : ""}`}
                    onClick={() => {
                      setSelectedSize(s);
                      setQty((q) => Math.min(q, Math.max(1, left)));
                    }}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
            {selectedSize != null && (
              <div className="stock-hint">
                {(stockMap[selectedSize] || 0) <= 0
                  ? "Rupture de stock"
                  : (stockMap[selectedSize] || 0) <= 3
                  ? `Plus que ${stockMap[selectedSize]} restants`
                  : "En stock"}
              </div>
            )}
          </div>

          <div className="qty-wish-row">
            <div className="qty">
              <button
                type="button"
                onClick={() =>
                  setQty((q) => Math.max(1, (q || 1) - 1))
                }
                aria-label="Diminuer la quantité"
              >
                −
              </button>
              <input
                type="number"
                min={1}
                value={qty}
                onChange={(e) =>
                  setQty(() =>
                    Math.max(1, parseInt(e.target.value || "1", 10))
                  )
                }
              />
              <button
                type="button"
                onClick={() => {
                  const max = selectedSize
                    ? stockMap[selectedSize] || 99
                    : 99;
                  setQty((q) => Math.min(max, (q || 1) + 1));
                }}
                aria-label="Augmenter la quantité"
              >
                +
              </button>
            </div>

            <button
              type="button"
              className={`wishlist-btn ${wishActive ? "active" : ""}`}
              aria-pressed={wishActive}
              disabled={!getId(product)}
              onClick={() => {
                const id2 = getId(product);
                if (!id2) return; // garde-fou

                const w = store.get("wishlist", []);
                const ix = w.findIndex((x) => x.id === id2);

                if (ix > -1) {
                  w.splice(ix, 1);
                  store.set("wishlist", w);
                  setWishActive(false);
                  showToast("Retiré des favoris");
                } else {
                  w.push({
                    id: id2,
                    name: product?.name ?? "Produit",
                    price: +(product?.price ?? 0),
                    image: firstImage(product),
                  });
                  store.set("wishlist", w);
                  setWishActive(true);
                  showToast("Ajouté aux favoris");
                }
              }}
            >
              {wishActive ? "♥ Dans les favoris" : "♡ Ajouter aux favoris"}
            </button>
          </div>

          <button
            className="add-to-cart"
            type="button"
            disabled={!selectedSize}
            onClick={addToCart}
          >
            Ajouter au panier
          </button>

          <details open>
            <summary>Détails de livraison</summary>
            <div className="detail-text">
              Livraison 24–72h au Maroc. Paiement à la livraison disponible.
            </div>
          </details>
          <details>
            <summary>Entretien & matériaux</summary>
            <div className="detail-text">
              Lavage à froid (30°C). Ne pas blanchir. Séchage à plat. Repassage doux.
            </div>
          </details>
        </div>
      </main>

      {/* Produits similaires */}
      {!!related.length && (
        <section className="related-section container">
          <h2 className="related-title">Vous aimerez aussi</h2>
          <div className="related-grid">
            {related.map((p) => (
              <Link
                key={p.id || p._id}
                to={`/product/${p.id || p._id}`}
                className="related-card"
              >
                <img src={firstImage(p)} alt={p.name} />
                <div className="related-info">
                  <div className="related-name">{p.name}</div>
                  <div className="related-price">{MAD(+p.price || 0)}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Overlay partagé */}
      <div
        className={`overlay ${cartOpen || menuOpen ? "show" : ""}`}
        onClick={closeAll}
        aria-hidden={!(cartOpen || menuOpen)}
      />
      {/* Tiroir NAV — sombre & à gauche, avec en-tête et X à droite */}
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
            <Link to="/about" reloadDocument>À propos</Link>
            <Link to="/contact.html" reloadDocument>Contact</Link>
            <Link to="/wishlist" reloadDocument>Favoris</Link>
          </nav>
        </div>
      </aside>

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
            type="button"
          >
            ✕
          </button>
        </header>

        <div className="cart-body">
          {!cartItems.length ? (
            <div className="cart-empty">
              Votre panier est vide.
              <button
                className="btn linklike"
                onClick={() => setCartOpen(false)}
                type="button"
              >
                Continuer les achats
              </button>
            </div>
          ) : (
            <ul className="cart-list">
              {cartItems.map((item, i) => (
                <li
                  key={`${item.id}-${item.size}-${i}`}
                  className="cart-line"
                >
                  <img
                    src={item.image || ""}
                    alt={item.name}
                    className="cart-thumb"
                  />
                  <div className="cart-info">
                    <div className="cart-name">
                      {item.name}{" "}
                      <span className="muted">• {item.size}</span>
                    </div>
                    <div className="cart-price">{MAD(item.price)}</div>
                    <div className="qty-row">
                      <span className="qty">{item.qty || 1}</span>
                    </div>
                  </div>
                  <div className="cart-line-actions">
                    <button
                      className="icon-btn"
                      onClick={() =>
                        setCartItems((prev) =>
                          prev.filter((_, ix) => ix !== i)
                        )
                      }
                      type="button"
                    >
                      🗑
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <footer className="cart-footer">
          <div className="cart-row">
            <span>Sous-total</span>
            <strong>
              {MAD(
                cartItems.reduce(
                  (s, i) => s + (i.price || 0) * (i.qty || 1),
                  0
                )
              )}
            </strong>
          </div>
          <div className="cart-row note">
            Frais de livraison et taxes calculés lors du paiement.
          </div>

          <div className="cart-actions">
            <button
              className="btn"
              onClick={() => setCartItems([])}
              disabled={!cartItems.length}
            >
              Vider le panier
            </button>
            <button
              className="btn"
              onClick={() => setCartOpen(false)}
              disabled={!cartItems.length}
            >
              Voir le panier
            </button>
            <button onClick={() => nav("/checkout")}>Paiement</button>
          </div>
        </footer>
      </aside>
    </div>
  );
}
