import React, { useEffect, useMemo, useState } from "react";

const API = import.meta.env.VITE_API ?? "http://localhost:4000/api";

/* ---------------- schema helpers ---------------- */
const getOrderId = (o) => o?.id ?? o?._id ?? o?.number ?? "NA";
const getOrderItems = (o) =>
  Array.isArray(o?.items) ? o.items : Array.isArray(o?.lines) ? o.lines : [];
const getOrderTotal = (o) => Number(o?.total ?? o?.amount ?? 0) || 0;
const getOrderPaidAt = (o) => o?.paidAt ?? o?.paymentDate ?? null;
const getOrderCreated = (o) => o?.createdAt ?? o?.date ?? o?.placedAt ?? null;
const getOrderDue = (o) => o?.dueAt ?? o?.shipBy ?? o?.deadline ?? null;
const getOrderStatus = (o) => String(o?.status ?? "").toLowerCase();
const isShipped = (o) =>
  Boolean(
    o?.shipped ??
      (o?.fulfillment && o.fulfillment.shipped) ??
      getOrderStatus(o) === "shipped"
  );
const isCancelled = (o) =>
  ["cancelled", "refunded", "canceled"].includes(getOrderStatus(o));
const isPaid = (o) =>
  Boolean(
    o?.paid ??
      (getOrderPaidAt(o) ? true : false) ??
      ["paid", "completed"].includes(getOrderStatus(o))
  );

const getProductId = (p) => p?.id ?? p?._id ?? p?.sku ?? "NA";
const getTitle = (p) => p?.title ?? p?.name ?? "Untitled";
const getCategory = (p) => p?.category ?? p?.cat ?? "";
const getStockBySize = (p) =>
  p?.stockBySize && typeof p.stockBySize === "object" ? p.stockBySize : null;
const getSizesArray = (p) =>
  Array.isArray(p?.sizes) ? p.sizes : Object.keys(getStockBySize(p) || {});
const getTotalStock = (p) => {
  if (typeof p?.totalQty === "number") return p.totalQty;
  if (p?.limitedQty?.left != null) return Number(p.limitedQty.left) || 0;
  const sbs = getStockBySize(p);
  if (sbs) return Object.values(sbs).reduce((a, b) => a + (Number(b) || 0), 0);
  return Number(p?.stock ?? 0) || 0;
};
const getCoverSrc = (p) => {
  const ph = "/images/placeholder.png";
  if (!Array.isArray(p?.images) || p.images.length === 0) return ph;
  const first = p.images[0];
  let src = typeof first === "string" ? first : first?.url ?? first?.path ?? "";
  if (!src) return ph;
  // normalize "src/..." to "/..."
  if (src.startsWith("src/")) src = "/" + src.replace(/^src\//, "");
  if (src.startsWith("assets/") || src.startsWith("images/") || src.startsWith("products/"))
    src = "/" + src;
  return src;
};

/* ---------------- tiny SVG line chart (no deps) ---------------- */
function LineChart({
  points,
  width = 640,
  height = 220,
  padding = 24,
  stroke = "#111827",
  fill = "rgba(17,24,39,.08)",
  onHoverPoint,
}) {
  if (!points || points.length === 0)
    return <div className="chart-empty">No revenue data.</div>;

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = 0;
  const maxY = Math.max(...ys, 1);
  const iw = width - padding * 2;
  const ih = height - padding * 2;

  const scaleX = (x) => padding + ((x - minX) / (maxX - minX || 1)) * iw;
  const scaleY = (y) => padding + ih - ((y - minY) / (maxY - minY || 1)) * ih;

  const path = points
    .map((p, i) =>
      i ? `L ${scaleX(p.x)} ${scaleY(p.y)}` : `M ${scaleX(p.x)} ${scaleY(p.y)}`
    )
    .join(" ");
  const area = `${path} L ${scaleX(points[points.length - 1].x)} ${scaleY(
    0
  )} L ${scaleX(points[0].x)} ${scaleY(0)} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="chart">
      {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
        const y = padding + ih - t * ih;
        return (
          <line
            key={i}
            x1={padding}
            x2={width - padding}
            y1={y}
            y2={y}
            stroke="#e5e7eb"
            strokeWidth="1"
          />
        );
      })}
      <path d={area} fill={fill} />
      <path
        d={path}
        fill="none"
        stroke={stroke}
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {points.map((p, i) => {
        const cx = scaleX(p.x);
        const cy = scaleY(p.y);
        return (
          <g
            key={i}
            onMouseEnter={() => onHoverPoint && onHoverPoint(p)}
            onFocus={() => onHoverPoint && onHoverPoint(p)}
          >
            <circle cx={cx} cy={cy} r="3.5" fill={stroke} />
            <circle cx={cx} cy={cy} r="10" fill="transparent" />
          </g>
        );
      })}
      <line
        x1={padding}
        x2={padding}
        y1={padding}
        y2={height - padding}
        stroke="#e5e7eb"
      />
      <line
        x1={padding}
        x2={width - padding}
        y1={height - padding}
        y2={height - padding}
        stroke="#e5e7eb"
      />
    </svg>
  );
}

/* ---------------- date utils ---------------- */
const toStartOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const fmtShort = (d) =>
  new Date(d).toLocaleDateString(undefined, { month: "short", day: "2-digit" });

/* ========================================================= */
export default function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [error, setError] = useState(null);

  const [range, setRange] = useState(30);
  const [hoverPoint, setHoverPoint] = useState(null);

  // inventory controls
  const [lowThreshold, setLowThreshold] = useState(3);
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [hint, setHint] = useState("");
  const [prodError, setProdError] = useState(null);

  // per-product editing state: id -> full size map
  const [edits, setEdits] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [savedId, setSavedId] = useState(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);
      setProdError(null);
      setSavedId(null);

      try {
        // PRODUCTS
        let pArr = [];
        let pSrc = "none";
        try {
          const res = await fetch(`${API}/products`, {
            headers: { Accept: "application/json" },
          });
          const text = await res.text();
          if (!res.ok) throw new Error(`GET /products -> ${res.status}`);
          const json = JSON.parse(text || "[]");
          pArr = Array.isArray(json)
            ? json
            : Array.isArray(json.products)
            ? json.products
            : Array.isArray(json.items)
            ? json.items
            : [];
          pSrc = "API";
        } catch (e) {
          setProdError(e?.message || "Could not load products.");
          pArr = [];
          pSrc = "error";
        }

        // ORDERS
        let oArr = [];
        let oSrc = "none";
        try {
          const token = (localStorage.getItem("ADMIN_TOKEN") || "").trim();
          const res = await fetch(`${API}/orders`, {
            credentials: "include",
            headers: {
              Accept: "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
          });
          if (res.ok) {
            const text = await res.text();
            const json = JSON.parse(text || "[]");
            oArr = Array.isArray(json)
              ? json
              : Array.isArray(json.orders)
              ? json.orders
              : [];
            oSrc = "API";
          } else {
            oSrc = `HTTP ${res.status}`;
          }
        } catch {
          oSrc = "error";
        }

        setProducts(pArr);
        setOrders(oArr);
        setHint(
          `Products: ${pArr.length} (${pSrc}) • Orders: ${oArr.length} (${oSrc}) • API ${API}`
        );
      } catch (e) {
        setError(e?.message || "Failed to load dashboard data.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  /* ---------- Revenue & late orders ---------- */
  const now = Date.now();

  const lateUnshipped = useMemo(() => {
    return orders
      .filter((o) => !isCancelled(o))
      .filter((o) => !isShipped(o))
      .filter((o) => {
        const due = getOrderDue(o);
        if (!due) return false;
        return new Date(due).getTime() < now;
      })
      .sort(
        (a, b) =>
          new Date(getOrderDue(a) || 0).getTime() -
          new Date(getOrderDue(b) || 0).getTime()
      );
  }, [orders, now]);

  const revenueSeries = useMemo(() => {
    const end = toStartOfDay(new Date());
    const start = addDays(end, -(range - 1));
    const buckets = new Map();
    for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
      buckets.set(toStartOfDay(d).getTime(), 0);
    }
    orders.forEach((o) => {
      if (isCancelled(o)) return;
      if (!isPaid(o)) return;
      const dateKey = toStartOfDay(
        getOrderPaidAt(o) ?? getOrderCreated(o) ?? Date.now()
      ).getTime();
      if (dateKey >= start.getTime() && dateKey <= end.getTime()) {
        buckets.set(dateKey, (buckets.get(dateKey) || 0) + getOrderTotal(o));
      }
    });
    return Array.from(buckets.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([k, v]) => ({ x: Number(k), y: Number(v) }));
  }, [orders, range]);

  const totalRevenue = useMemo(
    () => revenueSeries.reduce((a, p) => a + (p.y || 0), 0),
    [revenueSeries]
  );

  /* ---------- Inventory: filters & editing ---------- */
  const categories = useMemo(() => {
    const set = new Set(products.map(getCategory).filter(Boolean));
    return ["all", ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    let arr = products.slice();
    if (!showAllProducts) {
      arr = arr.filter((p) => getTotalStock(p) < Number(lowThreshold || 0));
    }
    if (categoryFilter !== "all") {
      arr = arr.filter((p) => getCategory(p) === categoryFilter);
    }
    arr.sort((a, b) => {
      const da = getTotalStock(a) - getTotalStock(b);
      return da !== 0 ? da : getTitle(a).localeCompare(getTitle(b));
    });
    return arr;
  }, [products, showAllProducts, lowThreshold, categoryFilter]);

  const buildBaseSizeMap = (p) => {
    const stock = getStockBySize(p);
    if (stock) return { ...stock };
    const sizes = getSizesArray(p);
    if (sizes.length) return Object.fromEntries(sizes.map((s) => [s, 0]));
    return { ONE: getTotalStock(p) || 0 };
  };

  const totalOfEdit = (edit) =>
    Object.values(edit || {}).reduce(
      (a, b) => a + (b === "" ? 0 : Number(b) || 0),
      0
    );

  const isChanged = (p, edit) => {
    const orig = getStockBySize(p) || buildBaseSizeMap(p);
    const keys = Array.from(new Set([...Object.keys(orig), ...Object.keys(edit || {})]));
    return keys.some(
      (k) => Number(orig[k] || 0) !== (edit?.[k] === "" ? 0 : Number(edit?.[k] || 0))
    );
  };

  const ensureSeeded = (prodId, product, prev) => {
    if (prev[prodId]) return prev[prodId];
    return buildBaseSizeMap(product);
    };

  const setQty = (product, size, rawVal) => {
    const prodId = getProductId(product);
    setEdits((prev) => {
      const base = ensureSeeded(prodId, product, prev);
      const next = { ...(prev[prodId] || base) };
      if (rawVal === "") next[size] = "";
      else {
        const n = Math.max(0, parseInt(String(rawVal), 10) || 0);
        next[size] = n;
      }
      return { ...prev, [prodId]: next };
    });
  };

  const inc = (product, size, delta) => {
    const prodId = getProductId(product);
    setEdits((prev) => {
      const base = ensureSeeded(prodId, product, prev);
      const next = { ...(prev[prodId] || base) };
      const curr = next[size] === "" ? 0 : Number(next[size] || 0);
      next[size] = Math.max(0, curr + delta);
      return { ...prev, [prodId]: next };
    });
  };

  const resetEdit = (p) => {
    const id = getProductId(p);
    setEdits((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const refreshProducts = async () => {
    const pr = await fetch(`${API}/products`, { headers: { Accept: "application/json" } });
    const text = await pr.text();
    const json = JSON.parse(text || "[]");
    const arr = Array.isArray(json)
      ? json
      : Array.isArray(json.products) ? json.products
      : Array.isArray(json.items) ? json.items : [];
    setProducts(arr);
  };

  const saveStock = async (p) => {
    const id = getProductId(p);
    const edit = edits[id] ?? buildBaseSizeMap(p);
    const stockBySize = Object.fromEntries(
      Object.entries(edit).map(([k, v]) => [k, Math.max(0, Number(v || 0))])
    );
    const sizes = Object.entries(stockBySize)
      .filter(([, qty]) => qty > 0)
      .map(([k]) => k);
    const total = Object.values(stockBySize).reduce((a, b) => a + (Number(b) || 0), 0);

    const updated = {
      ...p,
      stockBySize,
      sizes,
      limitedQty: { total, left: total },
      totalQty: total,
      lowStock: total < Number(lowThreshold || 0),
    };

    setSavingId(id);
    setSavedId(null);
    try {
      // Try common update endpoints
      const tries = [
        { url: `${API}/products/${encodeURIComponent(id)}`, method: "PATCH" },
        { url: `${API}/products/${encodeURIComponent(id)}`, method: "PUT" },
        { url: `${API}/admin/products/${encodeURIComponent(id)}`, method: "PATCH" },
        { url: `${API}/admin/products/${encodeURIComponent(id)}`, method: "PUT" },
      ];
      let ok = false, lastStatus = 0;

      for (const t of tries) {
        try {
          const res = await fetch(t.url, {
            method: t.method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(updated),
          });
          lastStatus = res.status;
          if (res.ok) { ok = true; break; }
        } catch { /* continue */ }
      }

      // Fallback: delete + re-create (works with your existing routes)
      if (!ok) {
        await fetch(`${API}/admin/products/${encodeURIComponent(id)}`, { method: "DELETE" });
        const cr = await fetch(`${API}/admin/products`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updated),
        });
        if (!cr.ok) throw new Error(`Save failed (${lastStatus || cr.status || "no route"})`);
      }

      await refreshProducts();
      setSavedId(id);
      setTimeout(() => setSavedId(null), 1500);
    } catch (e) {
      alert(e?.message || "Could not save stock.");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="admin-dashboard container">
      {/* top bar */}
      <header className="dash-bar">
        <h1>Dashboard</h1>
        <div className="dash-actions">
          <span className="muted small">{hint}</span>
          <button className="btn" onClick={() => location.reload()}>
            Refresh
          </button>
        </div>
      </header>

      {loading ? (
        <div className="muted">Loading…</div>
      ) : error ? (
        <div className="alert error">{error}</div>
      ) : (
        <>
          {/* KPIs */}
          <section className="kpis">
            {/* <div className="kpi">
              <div className="kpi-label">Revenue (last {range}d)</div>
              <div className="kpi-value">{totalRevenue.toLocaleString("fr-MA")} MAD</div>
            </div>
            <div className="kpi">
              <div className="kpi-label">Late & unshipped</div>
              <div className="kpi-value">{lateUnshipped.length}</div>
            </div> */}
            <div className="kpi">
              <div className="kpi-label">Products</div>
              <div className="kpi-value">{products.length}</div>
            </div>
          </section>

          {/* Revenue */}
          {/* <section className="card">
            <div className="card-head">
              <h2>Revenue</h2>
              <div className="segmented">
                {[7, 30, 90].map((n) => (
                  <button
                    key={n}
                    className={`seg-btn ${range === n ? "active" : ""}`}
                    onClick={() => setRange(n)}
                  >
                    {n}d
                  </button>
                ))}
              </div>
            </div>
            <div className="chart-wrap">
              <LineChart points={revenueSeries} onHoverPoint={setHoverPoint} />
            </div>
          </section> */}

          {/* Late orders */}
          {/* <section className="card">
            <div className="card-head">
              <h2>Orders to work on (late & not shipped)</h2>
            </div>
            {lateUnshipped.length === 0 ? (
              <div className="empty">No late orders</div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Placed</th>
                    <th>Ship-by / Due</th>
                    <th className="num">Items</th>
                    <th className="num">Total</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {lateUnshipped.map((o) => (
                    <tr key={getOrderId(o)}>
                      <td><strong>#{getOrderId(o)}</strong></td>
                      <td>{getOrderCreated(o) ? new Date(getOrderCreated(o)).toLocaleString() : "-"}</td>
                      <td className="late">{getOrderDue(o) ? new Date(getOrderDue(o)).toLocaleString() : "-"}</td>
                      <td className="num">{getOrderItems(o).length}</td>
                      <td className="num">{getOrderTotal(o).toLocaleString("fr-MA")} MAD</td>
                      <td>{getOrderStatus(o) || (isPaid(o) ? "paid" : "unpaid")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section> */}

          {/* Inventory editor */}
          <section className="card">
            <div className="card-head">
              <h2>Inventory</h2>
              <div className="inv-controls">
                <label className="small muted" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  Threshold
                  <input
                    type="number"
                    min="0"
                    value={lowThreshold}
                    onChange={(e) => setLowThreshold(e.target.value)}
                    style={{ width: 72, padding: "8px 10px", border: "1px solid var(--line)", borderRadius: 10 }}
                  />
                </label>

                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="cat-select"
                  aria-label="Filter by category"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>

                <button className="btn" onClick={() => setShowAllProducts((s) => !s)}>
                  {showAllProducts ? "Show low stock only" : "Show all products"}
                </button>
              </div>
            </div>

            {prodError && <div className="alert error" style={{ margin: "12px" }}>{prodError}</div>}

            {filteredProducts.length === 0 ? (
              <div className="empty">{showAllProducts ? "No products." : "All good — no low stock."}</div>
            ) : (
              <div
                className="inv-grid"
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                  gap: 16,
                }}
              >
                {filteredProducts.map((p) => {
                  const id = getProductId(p);
                  const edit = edits[id] ?? buildBaseSizeMap(p);
                  const total = totalOfEdit(edit);
                  const changed = isChanged(p, edit);
                  const saving = savingId === id;
                  const saved = savedId === id;

                  return (
                    <div className="inv-card" key={id} style={{ border: "1px solid var(--line)", borderRadius: 14, overflow: "hidden", background: "#fff" }}>
                      <div
                        className="inv-media"
                        style={{ aspectRatio: "4/5", overflow: "hidden", background: "#f8fafc" }}
                      >
                        <img
                          src={getCoverSrc(p)}
                          alt={getTitle(p)}
                          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                        />
                      </div>

                      <div className="inv-body" style={{ padding: 12 }}>
                        <div className="inv-head" style={{ marginBottom: 8 }}>
                          <div className="inv-title" style={{ fontWeight: 700 }}>{getTitle(p)}</div>
                          {getCategory(p) && <div className="inv-cat muted small">{getCategory(p)}</div>}
                        </div>

                        <div className="size-editor" style={{ display: "grid", gap: 8 }}>
                          {Object.keys(edit).map((size) => (
                            <div className="size-row" key={size} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <span className="tag" style={{ minWidth: 38, textAlign: "center", fontWeight: 700, border: "1px solid var(--line)", borderRadius: 999, padding: "4px 10px", background: "#f1f5f9" }}>
                                {size}
                              </span>
                              <div className="qty-controls" style={{ display: "flex", alignItems: "center", gap: 6, flex: 1 }}>
                                <button type="button" className="btn sm" onClick={() => inc(p, size, -1)}>-</button>
                                <input
                                  type="number"
                                  min="0"
                                  value={edit[size] === "" ? "" : String(edit[size] ?? 0)}
                                  onChange={(e) => setQty(p, size, e.target.value)}
                                  style={{ flex: 1, border: "1px solid var(--line)", borderRadius: 8, padding: "6px 8px" }}
                                />
                                <button type="button" className="btn sm" onClick={() => inc(p, size, +1)}>+</button>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="inv-meta" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10 }}>
                          <div className="total">Total: <strong>{total}</strong></div>
                          {saved && <div className="saved-flag small" style={{ color: "#065f46" }}>Saved</div>}
                        </div>

                        <div className="inv-actions" style={{ display: "flex", gap: 8, marginTop: 10 }}>
                          <button
                            className="btn"
                            type="button"
                            onClick={() => resetEdit(p)}
                            disabled={saving || !changed}
                          >
                            Reset
                          </button>
                          <button
                            className="btn primary"
                            type="button"
                            onClick={() => saveStock(p)}
                            disabled={saving || !changed}
                          >
                            {saving ? "Saving…" : "Save"}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
