import React, { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import "./AdminOrders.css";

const STATUS = ["new", "contacted", "in_progress", "delivered", "closed", "abandoned"];

const MAD = (n) =>
  new Intl.NumberFormat("fr-MA", {
    style: "currency",
    currency: "MAD",
    maximumFractionDigits: 0,
  }).format(Number(n) || 0);

const STATUS_META = {
  new:         { label: "New",        className: "ao-pill new" },
  contacted:   { label: "Contacted",  className: "ao-pill contacted" },
  in_progress: { label: "In Progress",className: "ao-pill progress" },
  delivered:   { label: "Delivered",  className: "ao-pill delivered" },
  closed:      { label: "Closed",     className: "ao-pill closed" },
  abandoned:   { label: "Abandoned",  className: "ao-pill abandoned" },
};

function ItemSummary({ items }) {
  return (
    <div className="ao-items">
      {items.map((it, i) => (
        <div key={i} className="ao-item">
          <span className="ao-item-name">
            {it.name} {it.size ? `(T${it.size})` : ""}
          </span>
          <span className="ao-item-dot">•</span>
          <span className="ao-item-qty">× {it.qty}</span>
          <span className="ao-item-price">{MAD((it.price || 0) * (it.qty || 1))}</span>
        </div>
      ))}
    </div>
  );
}

export default function AdminOrders() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState({});
  const [saved, setSaved] = useState({});
  const [error, setError] = useState("");

  const [q, setQ] = useState("");
  const [fStatus, setFStatus] = useState("all");
  const [lastReload, setLastReload] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const { orders } = await api("/orders");
      setRows(orders);
      setError("");
      setLastReload(new Date());
    } catch (e) {
      setError(e.message || "Failed to load orders");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const counts = useMemo(() => {
    const c = { all: rows.length };
    for (const s of STATUS) c[s] = rows.filter((r) => r.status === s).length;
    return c;
  }, [rows]);

  const filteredRows = useMemo(() => {
    const term = q.trim().toLowerCase();
    let list = rows;
    if (fStatus !== "all") list = list.filter((r) => r.status === fStatus);
    if (term) {
      list = list.filter((r) => {
        const name = `${r.customer?.firstName || ""} ${r.customer?.lastName || ""}`.toLowerCase();
        const phone = (r.customer?.phone || "").toLowerCase();
        const id = (r.id || "").toLowerCase();
        const hasItem = (r.items || []).some((it) => (it.name || "").toLowerCase().includes(term));
        return name.includes(term) || phone.includes(term) || id.includes(term) || hasItem;
      });
    }
    return list;
  }, [rows, q, fStatus]);

  function onLocalChange(id, patch) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  async function saveRow(id, patch) {
    setSaving((s) => ({ ...s, [id]: true }));
    try {
      const { order } = await api(`/orders/${id}`, { method: "PUT", body: patch });
      setRows((rs) => rs.map((r) => (r.id === id ? order : r)));
      setSaved((s) => ({ ...s, [id]: true }));
      setTimeout(() => setSaved((s) => ({ ...s, [id]: false })), 1400);
    } catch (e) {
      alert(e.message || "Save failed");
    } finally {
      setSaving((s) => ({ ...s, [id]: false }));
    }
  }

  if (loading) {
    return (
      <div className="admin-orders">
        <div className="ao-header">
          <h1>Orders</h1>
          <div className="ao-sub">Loading…</div>
        </div>
        <div className="ao-card ao-skel" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="admin-orders">
        <div className="ao-header">
          <h1>Orders</h1>
          <div className="ao-sub ao-error">{error}</div>
          <button className="ao-btn ao-ghost" onClick={load}>Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-orders">
      <div className="ao-header">
        <div>
          <h1>Orders</h1>
          <div className="ao-sub">
            {counts.all} total{lastReload ? ` • updated ${lastReload.toLocaleTimeString()}` : ""}
          </div>
        </div>
        <div className="ao-toolbar">
          <div className="ao-search">
            <span className="ao-icon" aria-hidden>⌕</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by client, phone, order id, or product…"
            />
          </div>
          <button className="ao-btn ao-ghost" onClick={load} title="Refresh">↻ Refresh</button>
        </div>
      </div>

      <div className="ao-tabs" role="tablist">
        {[
          { key: "all", label: "All" },
          ...STATUS.map((s) => ({ key: s, label: STATUS_META[s].label })),
        ].map((t) => (
          <button
            key={t.key}
            className={`ao-tab ${fStatus === t.key ? "active" : ""}`}
            onClick={() => setFStatus(t.key)}
            role="tab"
            aria-selected={fStatus === t.key}
          >
            {t.label}
            <span className="ao-count">{counts[t.key] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="ao-card ao-table-wrap ao-fade-in">
        <table className="ao-orders-table">
          <thead>
            <tr>
              <th>Order</th>
              <th>Client</th>
              <th>Phone</th>
              <th>Products</th>
              <th>Total</th>
              <th>Status</th>
              <th>Details</th>
              <th className="ao-col-actions"></th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.map((row) => (
              <tr key={row.id} className="ao-row">
                <td>
                  <div className="ao-id">
                    <b>{row.id.slice(0, 8)}</b>
                    <span className="ao-muted">{row.paymentMethod}</span>
                  </div>
                  <div className="ao-when">{new Date(row.createdAt).toLocaleString()}</div>
                </td>

                <td>
                  <div className="ao-client">
                    {row.customer.firstName} {row.customer.lastName}
                  </div>
                  {(row.customer.city || row.customer.address) && (
                    <div className="ao-muted ao-smaller">
                      {row.customer.city || ""} {row.customer.address ? `• ${row.customer.address}` : ""}
                    </div>
                  )}
                </td>

                <td>
                  <a className="ao-phone" href={`tel:${row.customer.phone}`} title="Call">
                    {row.customer.phone}
                  </a>
                </td>

                <td className="ao-products">
                  <ItemSummary items={row.items} />
                </td>

                <td className="ao-total">
                  {MAD(row.totals?.total || 0)}
                </td>

                <td className="ao-status">
                  <div className={`ao-status-badge ${STATUS_META[row.status]?.className || "ao-pill"}`}>
                    {STATUS_META[row.status]?.label || row.status}
                  </div>
                  <select
                    className="ao-status-select"
                    value={row.status}
                    onChange={(e) => onLocalChange(row.id, { status: e.target.value })}
                  >
                    {STATUS.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_META[s].label}
                      </option>
                    ))}
                  </select>
                </td>

                <td className="ao-details">
                  <textarea
                    value={row.details || ""}
                    onChange={(e) => onLocalChange(row.id, { details: e.target.value })}
                    rows={2}
                    placeholder="Notes about this customer/order…"
                  />
                </td>

                <td className="ao-actions">
                  <button
                    className={`ao-btn ao-primary ${saving[row.id] ? "is-loading" : ""} ${saved[row.id] ? "is-saved" : ""}`}
                    onClick={() =>
                      saveRow(row.id, {
                        status: row.status,
                        contacted: !!row.contacted,
                        started: !!row.started,
                        delivered: !!row.delivered,
                        closed: !!row.closed,
                        abandoned: !!row.abandoned,
                        details: row.details || "",
                      })
                    }
                    disabled={!!saving[row.id]}
                    title="Save changes"
                  >
                    <span className="ao-btn-label">Save</span>
                    <span className="ao-spinner" />
                    <span className="ao-check">✓</span>
                  </button>
                </td>
              </tr>
            ))}

            {!filteredRows.length && (
              <tr>
                <td colSpan={8} className="ao-empty">
                  No orders match your filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
