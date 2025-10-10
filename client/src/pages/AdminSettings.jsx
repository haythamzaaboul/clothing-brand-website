import React, { useEffect, useMemo, useState } from "react";
import { API } from "../lib/api";
import "./AdminSettings.css";

const DEFAULTS = {
  checkoutBlocked: false,
  minOrderAmount: 0,
  shopOpen: true,
  bannerEnabled: false,
  bannerText: "",
  whatsappChannelUrl: ""
};

export default function AdminSettings() {
  const [settings, setSettings] = useState(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [serverShape, setServerShape] = useState("flat"); // "flat" ou "wrapped" (settings: {})

  const [initial, setInitial] = useState(DEFAULTS);
  const dirty = useMemo(() => JSON.stringify(settings) !== JSON.stringify(initial), [settings, initial]);

  useEffect(() => {
    let cancel = false;
    (async () => {
      setError("");
      setOk("");
      setLoading(true);
      try {
        const res = await fetch(`${API}/settings`, { credentials: "include" });
        if (!res.ok) throw new Error(`GET /settings ${res.status}`);
        const data = await res.json();
        const s = data?.settings ? (setServerShape("wrapped"), data.settings) : data;
        const merged = { ...DEFAULTS, ...s };
        if (!cancel) {
          setSettings(normalizeTypes(merged));
          setInitial(normalizeTypes(merged));
        }
      } catch (e) {
        if (!cancel) setError(e.message || "Échec du chargement des paramètres. L’endpoint /settings est-il implémenté ?");
      } finally {
        if (!cancel) setLoading(false);
      }
    })();
    return () => { cancel = true; };
  }, []);

  function normalizeTypes(obj) {
    return {
      ...obj,
      checkoutBlocked: !!obj.checkoutBlocked,
      shopOpen: !!obj.shopOpen,
      bannerEnabled: !!obj.bannerEnabled,
      minOrderAmount: Number(obj.minOrderAmount || 0)
    };
  }

  function setField(k, v) {
    setSettings(s => normalizeTypes({ ...s, [k]: v }));
    setOk("");
    setError("");
  }

  async function save() {
    setSaving(true);
    setError("");
    setOk("");
    try {
      const payload = serverShape === "wrapped" ? { settings } : settings;
      const res = await fetch(`${API}/settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const msg = (await res.json().catch(() => ({})))?.error || res.statusText;
        throw new Error(msg || `PUT /settings ${res.status}`);
      }
      const data = await res.json().catch(() => ({}));
      const s = data?.settings ? data.settings : (Object.keys(data || {}).length ? data : settings);
      const merged = { ...settings, ...s };
      setInitial(normalizeTypes(merged));
      setSettings(normalizeTypes(merged));
      setOk("Enregistré !");
    } catch (e) {
      setError(e.message || "Échec de l’enregistrement.");
    } finally {
      setSaving(false);
    }
  }

  async function reload() {
    setLoading(true);
    setError("");
    setOk("");
    try {
      const res = await fetch(`${API}/settings`, { credentials: "include" });
      if (!res.ok) throw new Error(`GET /settings ${res.status}`);
      const data = await res.json();
      const s = data?.settings ? (setServerShape("wrapped"), data.settings) : data;
      const merged = { ...DEFAULTS, ...s };
      setInitial(normalizeTypes(merged));
      setSettings(normalizeTypes(merged));
    } catch (e) {
      setError(e.message || "Échec du rechargement.");
    } finally {
      setLoading(false);
    }
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "store-settings.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="as-page">
      <header className="as-header">
        <h1>Paramètres d’administration</h1>
        <p className="as-sub">Contrôlez la disponibilité des commandes et les préférences globales de la boutique.</p>
      </header>

      {error && <div className="as-alert as-error">{error}</div>}
      {ok && <div className="as-alert as-ok">{ok}</div>}

      <div className="as-grid">
        {/* Contrôle des commandes */}
        <section className="as-card">
          <div className="as-card-head">
            <h2>Contrôle des commandes</h2>
            <p>Mettre en pause les commandes clients ou exiger un montant minimum.</p>
          </div>

          <div className="as-row">
            <div className="as-label">
              <div className="as-key">Bloquer les commandes</div>
              <div className="as-help">Lorsqu’activé, les clients ne peuvent pas passer commande.</div>
            </div>
            <div className="as-control">
              <label className="as-switch">
                <input
                  type="checkbox"
                  checked={!!settings.checkoutBlocked}
                  onChange={(e) => setField("checkoutBlocked", e.target.checked)}
                />
                <span className="as-slider" />
              </label>
            </div>
          </div>

          <div className="as-row">
            <div className="as-label">
              <div className="as-key">Montant minimum de commande</div>
              <div className="as-help">Les commandes en dessous de ce montant ne sont pas acceptées (MAD). Mettre 0 pour désactiver.</div>
            </div>
            <div className="as-control">
              <input
                type="number"
                className="as-input as-input-sm"
                min={0}
                step="1"
                value={settings.minOrderAmount}
                onChange={(e) => setField("minOrderAmount", Number(e.target.value || 0))}
              />
            </div>
          </div>
        </section>

        {/* État de la boutique */}
        <section className="as-card">
          <div className="as-card-head">
            <h2>État de la boutique</h2>
            <p>Ouvrir/fermer la vitrine sans modifier les données produits.</p>
          </div>

          <div className="as-row">
            <div className="as-label">
              <div className="as-key">Boutique ouverte</div>
              <div className="as-help">Si désactivé, une mention « Boutique fermée » est affichée sur les pages clients.</div>
            </div>
            <div className="as-control">
              <label className="as-switch">
                <input
                  type="checkbox"
                  checked={!!settings.shopOpen}
                  onChange={(e) => setField("shopOpen", e.target.checked)}
                />
                <span className="as-slider" />
              </label>
            </div>
          </div>
        </section>

        {/* Bandeau d’annonce */}
        <section className="as-card">
          <div className="as-card-head">
            <h2>Bandeau d’annonce</h2>
            <p>Message optionnel affiché en haut du site client.</p>
          </div>

          <div className="as-row">
            <div className="as-label">
              <div className="as-key">Activer le bandeau</div>
              <div className="as-help">Pratique pour les promos, retards de livraison, vacances, etc.</div>
            </div>
            <div className="as-control">
              <label className="as-switch">
                <input
                  type="checkbox"
                  checked={!!settings.bannerEnabled}
                  onChange={(e) => setField("bannerEnabled", e.target.checked)}
                />
                <span className="as-slider" />
              </label>
            </div>
          </div>

          <div className="as-row">
            <div className="as-label">
              <div className="as-key">Texte du bandeau</div>
              <div className="as-help">Phrase courte et claire.</div>
            </div>
            <div className="as-control">
              <textarea
                rows={3}
                className="as-input"
                value={settings.bannerText}
                onChange={(e) => setField("bannerText", e.target.value)}
                placeholder="ex : Livraison gratuite ce week-end !"
              />
              <div className="as-preview">
                <div className={`as-banner ${settings.bannerEnabled ? "is-on" : "is-off"}`}>
                  {settings.bannerText?.trim() ? settings.bannerText : "Aperçu du bandeau…"}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Communication */}
        <section className="as-card">
          <div className="as-card-head">
            <h2>Communication</h2>
            <p>Liens et contacts visibles par les clients.</p>
          </div>

          <div className="as-row">
            <div className="as-label">
              <div className="as-key">Lien du canal WhatsApp</div>
              <div className="as-help">Utilisé par l’appel à l’action de la page d’accueil (à la place de la newsletter).</div>
            </div>
            <div className="as-control">
              <input
                className="as-input"
                type="url"
                value={settings.whatsappChannelUrl}
                onChange={(e) => setField("whatsappChannelUrl", e.target.value)}
                placeholder="https://wa.me/xxxxxxxxx"
              />
            </div>
          </div>
        </section>
      </div>

      <div className="as-actions">
        <div className="as-actions-left">
          <button className="as-btn as-ghost" onClick={reload} disabled={loading || saving}>
            Recharger
          </button>
          <button className="as-btn as-ghost" onClick={exportJson} disabled={saving}>
            Exporter en JSON
          </button>
          {dirty && <span className="as-dirty-dot" title="Modifications non enregistrées" />}
        </div>
        <div className="as-actions-right">
          <button
            className={`as-btn as-primary ${saving ? "is-loading" : ""}`}
            disabled={!dirty || saving}
            onClick={save}
          >
            <span>{saving ? "Enregistrement…" : "Enregistrer les modifications"}</span>
            <span className="as-spinner" />
          </button>
        </div>
      </div>

      {loading && <div className="as-loading">Chargement…</div>}
    </div>
  );
}
