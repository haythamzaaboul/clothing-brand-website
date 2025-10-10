import React, { useEffect, useMemo, useRef, useState } from "react";
import "./AdminProducts.css"; // vous pouvez garder le même fichier CSS

const API = import.meta.env.VITE_API ?? "http://localhost:4000/api";

const CATEGORIES = [
  "robe",
  "pijamas",
  "jelaba sport",
  "Qaftan",
  "tablier cuisine",
];

const TAILLES_PAR_DEFAUT = ["XS", "S", "M", "L", "XL", "2XL", "3XL"];

const slugify = (s = "") =>
  s
    .toString()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");

/** ------- utilitaires champs produit (tolérants aux schémas) ------- */
function getTitre(p) {
  return p?.title ?? p?.name ?? "Sans titre";
}
function getSlug(p) {
  return p?.slug ?? slugify(getTitre(p));
}
function getCategorie(p) {
  return p?.category ?? "-";
}
function getPrixMAD(p) {
  const val = p?.priceMAD ?? p?.price ?? 0;
  return Number(val) || 0;
}
function getQuantiteTotale(p) {
  if (typeof p?.totalQty === "number") return p.totalQty;
  if (p?.limitedQty?.total != null) return Number(p.limitedQty.total) || 0;
  if (p?.stockBySize && typeof p.stockBySize === "object") {
    return Object.values(p.stockBySize).reduce((a, b) => a + (Number(b) || 0), 0);
  }
  return 0;
}
function getCoverSrc(p) {
  const placeholder = `${import.meta.env.BASE_URL}assets/placeholder.png`;
  if (!Array.isArray(p?.images) || p.images.length === 0) return placeholder;

  const s = (v) => (typeof v === "string" ? v.trim().replace(/\\/g, "/") : "");
  const norm = (v) => {
    const x = s(v);
    if (!x) return "";
    if (/^(?:https?:)?\/\//.test(x) || /^data:/.test(x)) return x; // laisser URIs absolues/data
    let m = x.match(/^src\/(?:assets|images)\/(.+)$/);
    if (m) return `${import.meta.env.BASE_URL}assets/${m[1]}`;
    m = x.match(/^(?:\.\/|\/)?(?:assets|images)\/(.+)$/);
    if (m) return `${import.meta.env.BASE_URL}assets/${m[1]}`;
    return `${import.meta.env.BASE_URL}${x.replace(/^\.?\//, "")}`;
  };

  const first = p.images[0];
  if (typeof first === "string") return norm(first) || placeholder;
  if (first && typeof first.url === "string") return norm(first.url) || placeholder;
  return placeholder;
}

export default function AdminProduits() {
  // --------- liste produits (pour suppression) ----------
  const [chargement, setChargement] = useState(true);
  const [produits, setProduits] = useState([]);
  const [idsCoches, setIdsCoches] = useState(new Set());
  const [recherche, setRecherche] = useState("");
  const [filtreCat, setFiltreCat] = useState("all");
  const [idsOccupes, setIdsOccupes] = useState(new Set()); // spinner suppression par carte

  // --------- formulaire d’ajout ----------
  const addRef = useRef(null);
  const [enregistrement, setEnregistrement] = useState(false);
  const [statut, setStatut] = useState({ ok: null, msg: "" });

  const [form, setForm] = useState({
    title: "",
    category: "",
    priceMAD: "",
    description: "",
    sizes: TAILLES_PAR_DEFAUT.reduce((acc, s) => ((acc[s] = 0), acc), {}),
  });

  const totalQty = useMemo(
    () => Object.values(form.sizes).reduce((a, b) => a + (Number(b) || 0), 0),
    [form.sizes]
  );

  const [erreurChargement, setErreurChargement] = useState(null);

  const recupererProduits = async () => {
    setChargement(true);
    setErreurChargement(null);
    try {
      const res = await fetch(`${API}/products`, { headers: { Accept: "application/json" } });
      const text = await res.text();

      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`Réponse non-JSON depuis ${API}/products (statut ${res.status}).`);
      }

      const arr = Array.isArray(data)
        ? data
        : Array.isArray(data.products)
        ? data.products
        : Array.isArray(data.items)
        ? data.items
        : [];

      setProduits(arr);
      if (!Array.isArray(arr) || arr.length === 0) {
        setErreurChargement("Récupération OK mais la liste est vide.");
      }
    } catch (e) {
      setProduits([]);
      setErreurChargement(e?.message || "Échec du chargement des produits.");
    } finally {
      setChargement(false);
    }
  };

  useEffect(() => {
    recupererProduits();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- filtres ----------
  const filtresAppliques = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return produits.filter((p) => {
      const catOK = filtreCat === "all" || getCategorie(p) === filtreCat;
      const qOK =
        !q ||
        getTitre(p).toLowerCase().includes(q) ||
        getSlug(p).toLowerCase().includes(q);
      return catOK && qOK;
    });
  }, [produits, recherche, filtreCat]);

  // ---------- helpers ----------
  const basculerCoche = (id) => {
    setIdsCoches((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toutCocherVisible = () => {
    if (filtresAppliques.length === 0) return;
    const idsVisibles = new Set(filtresAppliques.map((p) => p.id));
    const toutSelectionne = [...idsVisibles].every((id) => idsCoches.has(id));
    setIdsCoches(toutSelectionne ? new Set() : idsVisibles);
  };

  // fichiers : images/vidéos
  const [fichiers, setFichiers] = useState([]); // [{ file, preview, kind: "image"|"video" }]

  const onChoisirFichiers = (e) => {
    const list = Array.from(e.target.files || []);
    const next = list.map((file) => {
      const kind = file.type?.startsWith("video/") ? "video" : "image";
      return {
        file,
        kind,
        preview: URL.createObjectURL(file),
      };
    });
    setFichiers((prev) => [...prev, ...next]);
    e.target.value = ""; // autoriser la re-sélection des mêmes fichiers
  };

  const retirerFichier = (idx) => {
    setFichiers((prev) => {
      const arr = [...prev];
      URL.revokeObjectURL(arr[idx]?.preview);
      arr.splice(idx, 1);
      return arr;
    });
  };

  const deplacerFichier = (idx, dir) => {
    setFichiers((prev) => {
      const arr = [...prev];
      const ni = idx + dir;
      if (ni < 0 || ni >= arr.length) return arr;
      [arr[idx], arr[ni]] = [arr[ni], arr[idx]];
      return arr;
    });
  };

  const majQuantiteTaille = (taille, val) => {
    const n = Math.max(0, parseInt(val || "0", 10) || 0);
    setForm((f) => ({ ...f, sizes: { ...f.sizes, [taille]: n } }));
  };

  const ajouterTaillePerso = () => {
    const s = prompt("Ajouter un libellé de taille (ex. 34, 38, XXL) :");
    if (!s) return;
    const key = s.trim();
    if (!key) return;
    setForm((f) => {
      if (f.sizes[key] != null) return f;
      return { ...f, sizes: { ...f.sizes, [key]: 0 } };
    });
  };

  // ---------- actions ----------
  const allerAuFormulaire = () =>
    addRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setStatut({ ok: false, msg: "Le titre est requis." });
      return;
    }
    if (!form.category) {
      setStatut({ ok: false, msg: "Veuillez sélectionner une catégorie." });
      return;
    }
    if (!fichiers.length) {
      setStatut({ ok: false, msg: "Sélectionnez au moins une image de produit." });
      return;
    }
    setEnregistrement(true);
    setStatut({ ok: null, msg: "" });

    try {
      // 1) upload des médias vers /assets
      const fd = new FormData();
      fichiers.forEach(({ file }) => fd.append("files", file));
      const up = await fetch(`${API}/admin/uploads`, { method: "POST", body: fd });
      if (!up.ok) throw new Error("Échec de l’upload.");
      const upJson = await up.json();

      // normaliser le retour → tableau de chemins
      const imagePaths = (upJson?.files || [])
        .map((f) => (typeof f === "string" ? f : f.url))
        .map((u) => (u?.startsWith("/assets/") ? `src${u}` : u));

      // normaliser les tailles → nombres
      const stockBySize = Object.fromEntries(
        Object.entries(form.sizes).map(([k, v]) => [k, Math.max(0, Number(v) || 0)])
      );

      // sizes[] = tailles avec quantité > 0
      const sizesArray = Object.entries(stockBySize)
        .filter(([, qty]) => qty > 0)
        .map(([size]) => size);

      // total
      const total = Object.values(stockBySize).reduce((a, b) => a + (Number(b) || 0), 0);

      // charge utile finale (schéma tolérant)
      const payload = {
        id: "p_" + Math.random().toString(36).slice(2, 12),
        name: form.title.trim(),
        slug: slugify(form.title),
        category: form.category,
        price: Number(form.priceMAD || 0),
        description: form.description.trim(),
        sizes: sizesArray,
        stockBySize,
        limitedQty: { total, left: total },
        images: imagePaths,
        status: "active",
      };

      // 3) sauvegarde dans products.json via API
      const res = await fetch(`${API}/admin/products`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Échec de l’enregistrement.");

      // rafraîchir la liste
      await recupererProduits();

      // reset formulaire
      setFichiers((prev) => (prev.forEach((p) => URL.revokeObjectURL(p.preview)), []));
      setForm({
        title: "",
        category: "",
        priceMAD: "",
        description: "",
        sizes: Object.fromEntries(Object.keys(form.sizes).map((k) => [k, 0])),
      });
      setStatut({ ok: true, msg: "Produit enregistré avec succès." });
    } catch (err) {
      setStatut({ ok: false, msg: err.message || "Impossible d’enregistrer le produit." });
    } finally {
      setEnregistrement(false);
    }
  };

  const handleDeleteOne = async (id, opts = { confirm: true }) => {
    if (!id) return;
    if (opts.confirm && !confirm("Supprimer ce produit ?")) return;

    setIdsOccupes((prev) => new Set(prev).add(id));
    try {
      const res = await fetch(`${API}/admin/products/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Échec de la suppression.");
      // suppression optimiste
      setProduits((prev) => prev.filter((p) => p.id !== id));
      setIdsCoches((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    } catch (e) {
      alert(e.message || "Échec de la suppression.");
    } finally {
      setIdsOccupes((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleSuppressionMultiple = async () => {
    if (idsCoches.size === 0) return;
    if (!confirm(`Supprimer ${idsCoches.size} produit(s) sélectionné(s) ?`)) return;

    // suppressions séquentielles (peut être parallélisé si l’API le supporte)
    for (const id of Array.from(idsCoches)) {
      await handleDeleteOne(id, { confirm: false });
    }
  };

  return (
    <div className="admin-products">
      {/* En-tête de page */}
      <div className="admin-bar container">
        <h1>Produits</h1>
        <div className="admin-actions">
          <button
            className="btn secondary"
            onClick={handleSuppressionMultiple}
            disabled={idsCoches.size === 0}
          >
            Supprimer la sélection
          </button>
          <button className="btn" onClick={recupererProduits} aria-label="Rafraîchir">
            Rafraîchir
          </button>
          <button className="btn primary" onClick={allerAuFormulaire}>
            + Ajouter un produit
          </button>
        </div>
      </div>

      {/* Filtres */}
      <section className="container filter-wrap">
        <div className="filters">
          <div className="search">
            <input
              type="text"
              placeholder="Rechercher par titre ou slug…"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
            />
          </div>
          <div className="cat-filter">
            <select
              value={filtreCat}
              onChange={(e) => setFiltreCat(e.target.value)}
              aria-label="Filtrer par catégorie"
            >
              <option value="all">Toutes les catégories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="select-all">
            <label className="checkbox">
              <input
                type="checkbox"
                onChange={toutCocherVisible}
                checked={
                  filtresAppliques.length > 0 &&
                  filtresAppliques.every((p) => idsCoches.has(p.id))
                }
              />
              <span>Tout sélectionner (visible)</span>
            </label>
          </div>
        </div>
      </section>

      {/* Grille des cartes */}
      <section className="container list-wrap">
        {chargement ? (
          <div className="muted">Chargement…</div>
        ) : filtresAppliques.length === 0 ? (
          <div className="empty">
            <p>Aucun produit trouvé.</p>
            <button className="btn" onClick={allerAuFormulaire}>
              Créer votre premier produit
            </button>
          </div>
        ) : (
          <div className="prod-card-grid">
            {filtresAppliques.map((p) => {
              const id = p.id;
              const coche = idsCoches.has(id);
              const occupe = idsOccupes.has(id);
              return (
                <div className={`prod-card ${coche ? "selected" : ""}`} key={id}>
                  <div className="card-top">
                    <label className="checkbox">
                      <input
                        type="checkbox"
                        checked={coche}
                        onChange={() => basculerCoche(id)}
                      />
                      <span>Sélectionner</span>
                    </label>
                  </div>

                  <div className="image-wrap">
                    <img src={getCoverSrc(p)} alt={getTitre(p)} />
                  </div>

                  <div className="card-body">
                    <div className="card-title" title={getTitre(p)}>
                      <strong>{getTitre(p)}</strong>
                    </div>
                    <div className="card-sub">
                      <span className="muted small">{getSlug(p)}</span>
                    </div>
                    <div className="card-meta">
                      <span className="pill">{getCategorie(p)}</span>
                      <span className="qty">
                        Qté : <strong>{getQuantiteTotale(p)}</strong>
                      </span>
                    </div>
                    <div className="card-price">
                      {getPrixMAD(p).toLocaleString("fr-MA")} MAD
                    </div>
                  </div>

                  <div className="card-actions">
                    <button
                      className="btn danger"
                      disabled={occupe}
                      onClick={() => handleDeleteOne(id)}
                      title="Supprimer ce produit"
                    >
                      {occupe ? "Suppression…" : "Supprimer"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Ajout d’un nouveau produit */}
      <section ref={addRef} className="container add-wrap">
        <div className="add-card">
          <h2>Ajouter un nouveau produit</h2>

          <form className="add-form" onSubmit={handleSave}>
            {/* images */}
            <div className="block">
              <label className="lbl">Images</label>
              <div className="uploader">
                <input
                  id="filepick"
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  onChange={onChoisirFichiers}
                />
                <label htmlFor="filepick" className="pick-btn">
                  Parcourir les médias
                </label>
                <span className="muted small">
                  PNG/JPG/WebP/vidéo. La première image devient la couverture.
                </span>
              </div>
              {fichiers.length > 0 && (
                <div className="preview-grid">
                  {fichiers.map((p, idx) => (
                    <div className="preview" key={idx}>
                      {p.kind === "video" ? (
                        <video src={p.preview} controls muted playsInline />
                      ) : (
                        <img src={p.preview} alt="" />
                      )}
                      <div className="preview-actions">
                        <button type="button" onClick={() => deplacerFichier(idx, -1)} title="Déplacer à gauche">←</button>
                        <button type="button" onClick={() => deplacerFichier(idx, +1)} title="Déplacer à droite">→</button>
                        <button type="button" onClick={() => retirerFichier(idx)} title="Retirer">✕</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* infos de base */}
            <div className="grid-2">
              <div className="block">
                <label className="lbl" htmlFor="title">
                  Titre *
                </label>
                <input
                  id="title"
                  type="text"
                  value={form.title}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, title: e.target.value }))
                  }
                  placeholder="ex. Robe satinée Azur"
                  required
                />
                <div className="muted small">{slugify(form.title)}</div>
              </div>

              <div className="block">
                <label className="lbl" htmlFor="price">
                  Prix (MAD)
                </label>
                <input
                  id="price"
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={form.priceMAD}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, priceMAD: e.target.value }))
                  }
                  placeholder="ex. 249"
                />
              </div>
            </div>

            {/* catégories (pills) */}
            <div className="block">
              <label className="lbl">Catégorie</label>
              <div className="pill-grid">
                {CATEGORIES.map((cat) => (
                  <label
                    key={cat}
                    className={`pill ${form.category === cat ? "active" : ""}`}
                  >
                    <input
                      type="radio"
                      name="category"
                      value={cat}
                      checked={form.category === cat}
                      onChange={() =>
                        setForm((f) => ({ ...f, category: cat }))
                      }
                    />
                    <span>{cat}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* description */}
            <div className="block">
              <label className="lbl" htmlFor="desc">
                Description
              </label>
              <textarea
                id="desc"
                rows={5}
                value={form.description}
                placeholder="Tissu, coupe, entretien…"
                onChange={(e) =>
                  setForm((f) => ({ ...f, description: e.target.value }))
                }
              />
            </div>

            {/* tailles & quantités */}
            <div className="block">
              <label className="lbl">Tailles & quantités</label>
              <div className="sizes-grid">
                {Object.keys(form.sizes).map((sz) => (
                  <div key={sz} className="size-row">
                    <span className="tag">{sz}</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      value={form.sizes[sz]}
                      onChange={(e) => majQuantiteTaille(sz, e.target.value)}
                      placeholder="0"
                    />
                  </div>
                ))}
              </div>
              <div className="size-actions">
                <button type="button" className="btn" onClick={ajouterTaillePerso}>
                  + Ajouter une taille
                </button>
                <div className="muted small">
                  Nombre total de pièces : <strong>{totalQty}</strong>
                </div>
              </div>
            </div>

            {/* statut */}
            {statut.ok === false && (
              <div className="alert error">{statut.msg}</div>
            )}
            {statut.ok === true && (
              <div className="alert success">{statut.msg}</div>
            )}

            <div className="form-actions">
              <button type="submit" className="btn primary" disabled={enregistrement}>
                {enregistrement ? "Enregistrement…" : "Enregistrer"}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setFichiers((prev) => (
                    prev.forEach((p) => URL.revokeObjectURL(p.preview)), []
                  ));
                  setForm({
                    title: "",
                    category: "",
                    priceMAD: "",
                    description: "",
                    sizes: TAILLES_PAR_DEFAUT.reduce(
                      (acc, s) => ((acc[s] = 0), acc),
                      {}
                    ),
                  });
                  setStatut({ ok: null, msg: "" });
                }}
              >
                Réinitialiser
              </button>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
