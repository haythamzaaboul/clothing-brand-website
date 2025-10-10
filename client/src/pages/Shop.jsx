import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./Shop.css";

const API = import.meta.env.VITE_API ?? "http://localhost:4000/api";

/* =======================
   Helpers
======================= */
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

function firstImage(p) {
  const arr = Array.isArray(p.images) ? p.images : [];
  const urlOrObj =
    arr.find((x) =>
      typeof x === "string"
        ? !/\.(mp4|webm|mov)$/i.test(x)
        : x && typeof x.url === "string" && !/\.(mp4|webm|mov)$/i.test(x.url)
    ) ?? arr[0];
  if (!urlOrObj) return "";
  return typeof urlOrObj === "string"
    ? normalizeAssetPath(urlOrObj)
    : normalizeAssetPath(urlOrObj.url);
}
function getSizes(p) {
  if (Array.isArray(p.sizes) && p.sizes.length) return p.sizes;
  if (Array.isArray(p.variants))
    return p.variants.map((v) => v.size).filter(Boolean);
  return [];
}
function getColors(p) {
  const out = new Set();
  if (typeof p.color === "string") out.add(p.color);
  if (Array.isArray(p.colors)) p.colors.forEach((c) => c && out.add(c));
  if (Array.isArray(p.variants))
    p.variants.forEach((v) => v?.color && out.add(v.color));
  return [...out];
}
function getStock(p) {
  if (p.stockBySize && typeof p.stockBySize === "object") {
    return Object.values(p.stockBySize).reduce((a, b) => a + (+b || 0), 0);
  }
  if (Array.isArray(p.variants)) {
    return p.variants.reduce((a, v) => a + (+v.stock || 0), 0);
  }
  if (p.limitedQty && typeof p.limitedQty.left === "number") {
    return Math.max(0, +p.limitedQty.left);
  }
  return Array.isArray(p.sizes) && p.sizes.length ? 5 : 0;
}
const store = {
  get(k, f) {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; }
    catch { return f; }
  },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
};

/* =======================
   Badges
======================= */
const Badges = ({ p, stock }) => {
  if (stock === 0) return <span className="badge red">Rupture de stock</span>;
  if (p.lowStock || stock <= 3) return <span className="badge amber">Stock faible</span>;
  if (p.limitedQty && typeof p.limitedQty.left === "number")
    return <span className="badge green">Il reste {p.limitedQty.left}</span>;
  return null;
};

/* =======================
   Header (FR uniquement)
======================= */
function Header({ cartCount, onOpenCart, onOpenMenu }) {
  return (
    <header className="site-header" role="banner">
      <div className="header-row container">
        <button className="hamburger" aria-label="Ouvrir le menu" type="button" onClick={onOpenMenu}>
          <span></span><span></span>
        </button>

        <Link to="/" className="brand" aria-label="Accueil MyBrand">MyBrand</Link>

        <nav className="nav-links">
          <Link to="/">Accueil</Link>
          <Link to="/shop" aria-current="page">Boutique</Link>
          <Link to="/wishlist" reloadDocument>Wishlist</Link>
          <Link to="/about" reloadDocument>À propos</Link>
          <Link to="/contact" reloadDocument>Contact</Link>
        </nav>

        <div className="header-actions">
          <button type="button" className="icon-btn cart-btn" aria-label="Ouvrir le panier" onClick={onOpenCart}>
            <span role="img" aria-label="panier">🛒</span>
            <span className="bubble" aria-hidden>{cartCount}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

/* =======================
   Shop page
======================= */
export default function Shop() {
  const navigate = useNavigate();

  // UI
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  // Données serveur
  const [raw, setRaw] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  // Filtres (en ligne comme l’image)
  const [catSel, setCatSel] = useState("");      // une seule catégorie
  const [sizeSel, setSizeSel] = useState("");    // une seule taille
  const [colorSel, setColorSel] = useState("");  // une seule couleur
  const [maxPrice, setMaxPrice] = useState(0);   // plafond prix via "Prix ▾"
  const [sort, setSort] = useState("featured");  // tri

  // Cart
  const [cartOpen, setCartOpen] = useState(false);
  const [cartItems, setCartItems] = useState(() => store.get("cart", []));
  const cartCount = useMemo(
    () => cartItems.reduce((n, i) => n + (i.qty || 1), 0),
    [cartItems]
  );

  // Toast
  const [toastMsg, setToastMsg] = useState("");
  const toastTimer = useRef(null);

  // Blocage des commandes (optionnel déjà présent)
  const ordersBlocked = store.get("blockOrders", false) === true;

  // Persist cart
  useEffect(() => { store.set("cart", cartItems); }, [cartItems]);

  // Scroll lock pour les tiroirs (menu/panier)
  useEffect(() => {
    const anyOpen = cartOpen || menuOpen;
    document.body.style.overflow = anyOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [cartOpen, menuOpen]);

  // Charger produits
  useEffect(() => {
    let cancelled = false;
    (async function load() {
      try {
        setLoading(true);
        const r = await fetch(`${API}/products`, { credentials: "include" });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        const items = Array.isArray(data.items) ? data.items : Array.isArray(data) ? data : [];
        if (!cancelled) {
          setRaw(items);
          const max = Math.max(0, ...items.map((p) => +p.priceMAD || +p.price || 0));
          setMaxPrice(max);
        }
      } catch (e) {
        if (!cancelled) setErr(e.message || "Échec du chargement des produits");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Listes pour les filtres
  const allCategories = useMemo(
    () => [...new Set(raw.map((p) => p.category).filter(Boolean))],
    [raw]
  );
  const allSizes = useMemo(() => {
    const s = new Set();
    raw.forEach((p) => getSizes(p).forEach((x) => s.add(x)));
    return [...s];
  }, [raw]);
  const allColors = useMemo(() => {
    const s = new Set();
    raw.forEach((p) => getColors(p).forEach((c) => s.add(c)));
    return [...s];
  }, [raw]);

  // Enrichissement
  const enriched = useMemo(
    () =>
      raw.map((p) => ({
        ...p,
        _stock: getStock(p),
        _sizes: getSizes(p),
        _colors: getColors(p),
        _img: firstImage(p),
        _price: +p.priceMAD || +p.price || 0,
        _id2: p.id || p._id,
      })),
    [raw]
  );

  // MAD formatter (FR-MA)
  const MAD = useMemo(
    () => (n) =>
      new Intl.NumberFormat("fr-MA", {
        style: "currency",
        currency: "MAD",
        maximumFractionDigits: 0,
      }).format(Number(n) || 0),
    []
  );

  // Filtrage + tri
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = enriched.filter((p) => {
      if (q) {
        const hay = `${p.name || ""} ${p.description || ""} ${p.category || ""} ${Array.isArray(p._sizes) ? p._sizes.join(" ") : ""} ${Array.isArray(p._colors) ? p._colors.join(" ") : ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (catSel && p.category !== catSel) return false;
      if (sizeSel && !p._sizes.includes(sizeSel)) return false;
      if (colorSel && !p._colors.includes(colorSel)) return false;
      if (p._price > maxPrice) return false;
      return true;
    });

    const cmp =
      sort === "price-asc"
        ? (a, b) => a._price - b._price
        : sort === "price-desc"
        ? (a, b) => b._price - a._price
        : sort === "lowfirst"
        ? (a, b) =>
            (b._stock <= 3) - (a._stock <= 3) || a._stock - b._stock || a._price - b._price
        : (a, b) => {
            const s = (b._stock > 0) - (a._stock > 0);
            if (s) return s;
            const l = (b._stock <= 3) - (a._stock <= 3);
            if (l) return l;
            return a._price - b._price;
          };

    return list.sort(cmp);
  }, [enriched, query, catSel, sizeSel, colorSel, maxPrice, sort]);

  // Utils panier & toast
  function showToast(msg) {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(""), 1500);
  }
  function getMaxQtyFor(id) {
    const prod = enriched.find((p) => p._id2 === id);
    const stock = prod ? getStock(prod) : Infinity;
    return stock > 0 ? stock : 1;
  }
  function addToCart(p) {
    if (ordersBlocked) { showToast("Les commandes sont temporairement suspendues."); return; }
    const id = p.id || p._id;
    const max = getMaxQtyFor(id);
    setCartItems((prev) => {
      const next = prev.map((x) => ({ ...x }));
      const found = next.find((i) => i.id === id);
      if (found) found.qty = Math.min((found.qty || 1) + 1, Math.max(1, max || 1));
      else next.push({ id, name: p.name, price: p._price, qty: 1, image: firstImage(p) });
      return next;
    });
    showToast("Ajouté au panier");
  }
  function incrementQty(id) {
    const max = getMaxQtyFor(id);
    setCartItems((prev) => prev.map((i) => (i.id === id ? { ...i, qty: Math.min((i.qty || 1) + 1, max) } : i)));
  }
  function decrementQty(id) {
    setCartItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, qty: Math.max((i.qty || 1) - 1, 1) } : i)).filter((i) => (i.qty || 1) > 0)
    );
  }
  function removeItem(id) { setCartItems((prev) => prev.filter((i) => i.id !== id)); }
  function clearCart() { setCartItems([]); }
  const subtotal = useMemo(() => cartItems.reduce((s, i) => s + (i.price || 0) * (i.qty || 1), 0), [cartItems]);

  const closeAll = () => { setCartOpen(false); setMenuOpen(false); };

  // Prix: options pratiques (le max dynamique reste la valeur par défaut)
  const absoluteMaxPrice = useMemo(
    () => Math.max(0, ...raw.map((p) => +p.priceMAD || +p.price || 0)),
    [raw]
  );

  return (
    <>
      <div className="shop-page" dir="ltr" lang="fr">
        {/* Bannière commandes en pause */}
        {ordersBlocked && (
          <div className="blocked-banner">
            ⏸️ Les commandes sont temporairement suspendues. Vous pouvez toujours parcourir les produits.
          </div>
        )}

        {/* Header */}
        <Header
          cartCount={cartCount}
          onOpenCart={() => setCartOpen(true)}
          onOpenMenu={() => setMenuOpen(true)}
        />

        <main className="container">
          {/* Barre d’outils */}
          <div className="toolbar">
            <div className="search" role="search" aria-label="Rechercher des produits ou des descriptions">
              <span></span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher des produits ou des descriptions"
              />
            </div>

            {/* Filtres en ligne (comme l’image) */}
            <select
              className="select"
              value={catSel}
              onChange={(e) => setCatSel(e.target.value)}
              aria-label="Filtre Catégorie"
              title="Catégorie"
            >
              <option value="">{`Catégorie`}</option>
              {allCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select
              className="select"
              value={sizeSel}
              onChange={(e) => setSizeSel(e.target.value)}
              aria-label="Filtre Taille"
              title="Taille"
            >
              <option value="">{`Taille`}</option>
              {allSizes.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <select
              className="select"
              value={String(maxPrice)}
              onChange={(e) => setMaxPrice(+e.target.value)}
              aria-label="Filtre Prix"
              title="Prix"
            >
              <option value={absoluteMaxPrice}>{`Prix`}</option>
              <option value={200}>{`≤ ${MAD(200)}`}</option>
              <option value={400}>{`≤ ${MAD(400)}`}</option>
              <option value={700}>{`≤ ${MAD(700)}`}</option>
              <option value={1000}>{`≤ ${MAD(1000)}`}</option>
              <option value={absoluteMaxPrice}>{`Tous les prix`}</option>
            </select>


            {/* Tri (FR) */}
            <select
              className="select"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Trier les produits"
              title="Trier"
            >
              <option value="featured">Mis en avant</option>
              <option value="price-asc">Prix : du plus bas au plus élevé</option>
              <option value="price-desc">Prix : du plus élevé au plus bas</option>
              <option value="lowfirst">Stock faible d’abord</option>
            </select>
          </div>

          {/* Résultats */}
          <section>
            {err && <div className="card" style={{marginBottom:12}}>Erreur : {err}</div>}
            {loading && <div className="card" style={{marginBottom:12}}>Chargement…</div>}
            <div className="grid" aria-live="polite">
              {filtered.map((p) => {
                const stock = p._stock;
                const id = p.id || p._id;
                return (
                  <article key={id} className="product">
                    <Link className="media" to={`/product/${id}`} aria-label={`Ouvrir ${p.name}`}>
                      <Badges p={p} stock={stock} />
                      <button
                        className={`wishlist ${store.get("wishlist", []).some((w) => w.id === id) ? "active" : ""}`}
                        onClick={(e) => {
                          e.preventDefault();
                          const wish = store.get("wishlist", []);
                          const idx = wish.findIndex((w) => w.id === id);
                          if (idx > -1) {
                            wish.splice(idx, 1);
                            store.set("wishlist", wish);
                            showToast("Retiré de la liste");
                          } else {
                            wish.push({ id, name: p.name, price: p._price, image: p._img });
                            store.set("wishlist", wish);
                            showToast("Ajouté à la liste");
                          }
                        }}
                        aria-label="Ajouter à la liste"
                        type="button"
                      >
                        ❤
                      </button>
                      <img src={p._img || ""} alt={p.name} loading="lazy" />
                    </Link>
                    <div className="content">
                      <div className="title">{p.name}</div>
                      <div className="meta">
                        {p.category} • {p._sizes.join(", ")}
                        {p._colors.length ? ` • ${p._colors.join(", ")}` : ""}
                      </div>
                      <div className="price">{MAD(p._price)}</div>
                      <div className="actions">
                        <button
                          className="btn"
                          type="button"
                          onClick={() => {
                            const wish = store.get("wishlist", []);
                            const idx = wish.findIndex((w) => w.id === id);
                            if (idx > -1) {
                              wish.splice(idx, 1);
                              store.set("wishlist", wish);
                              showToast("Retiré de la liste");
                            } else {
                              wish.push({ id, name: p.name, price: p._price, image: p._img });
                              store.set("wishlist", wish);
                              showToast("Ajouté à la liste");
                            }
                          }}
                        >
                          Ajouter à la liste
                        </button>
                        <button
                          className="btn primary"
                          type="button"
                          disabled={ordersBlocked}
                          onClick={() => addToCart(p)}
                        >
                          Ajouter au panier
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </main>

        {/* WhatsApp FAB */}
        <a
          href="https://wa.me/212600000000"
          target="_blank"
          rel="noreferrer"
          className="whatsapp-float"
          aria-label="Contactez-nous sur WhatsApp"
        >
          <img src={normalizeAssetPath("src/assets/whatsapp.png")} alt="WhatsApp" />
        </a>

        {/* Overlay pour menu/panier */}
        <div
          className={`overlay ${(cartOpen || menuOpen) ? "show" : ""}`}
          onClick={closeAll}
          aria-hidden={!(cartOpen || menuOpen)}
        />

        {/* NAV drawer */}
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
              <Link to="/wishlist" reloadDocument>Wishlist</Link>
              <Link to="/about" reloadDocument>À propos</Link>
              <Link to="/contact" reloadDocument>Contact</Link>
            </nav>
          </div>
        </aside>

        {/* Panier */}
        <aside
          className={`cart-drawer ${cartOpen ? "open" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-label="Panier"
        >
          <header className="cart-header">
            <h3>Mon panier</h3>
            <button className="icon-btn" onClick={() => setCartOpen(false)} aria-label="Fermer le panier" type="button">✕</button>
          </header>

          <div className="cart-body">
            {cartItems.length === 0 ? (
              <div className="cart-empty">
                Votre panier est vide.
                <button className="btn linklike" onClick={() => setCartOpen(false)} type="button">
                  Continuer vos achats
                </button>
              </div>
            ) : (
              <ul className="cart-list">
                {cartItems.map((item) => (
                  <li key={item.id} className="cart-line">
                    <img src={item.image || ""} alt={item.name} className="cart-thumb" />
                    <div className="cart-info">
                      <div className="cart-name">{item.name}</div>
                      <div className="cart-price">{MAD(item.price)}</div>
                      <div className="qty-row">
                        <button className="qty-btn" onClick={() => decrementQty(item.id)} aria-label={`Diminuer la quantité de ${item.name}`} type="button">−</button>
                        <span className="qty">{item.qty || 1}</span>
                        <button className="qty-btn" onClick={() => incrementQty(item.id)} aria-label={`Augmenter la quantité de ${item.name}`} type="button">+</button>
                      </div>
                    </div>
                    <div className="cart-line-actions">
                      <button className="icon-btn" onClick={() => removeItem(item.id)} aria-label={`Retirer ${item.name}`} type="button">🗑</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <footer className="cart-footer">
            <div className="cart-row">
              <span>Sous-total</span>
              <strong>{MAD(subtotal)}</strong>
            </div>
            <div className="cart-row note">Frais de port et taxes calculés au paiement.</div>

            <div className="cart-actions">
              <button className="btn" onClick={clearCart} disabled={!cartItems.length} type="button">Vider le panier</button>
              <button
                className="btn"
                onClick={() => { setCartOpen(false); navigate("/cart"); }}
                disabled={!cartItems.length}
                type="button"
              >
                Voir le panier
              </button>
              <button
                className="btn primary"
                disabled={!cartItems.length || ordersBlocked}
                onClick={() => { setCartOpen(false); navigate("/checkout"); }}
                type="button"
              >
                Paiement
              </button>
            </div>
          </footer>
        </aside>

        {/* Toast */}
        <div className={`toast ${toastMsg ? "show" : ""}`} role="status" aria-live="polite">
          {toastMsg}
        </div>
      </div>
    </>
  );
}
