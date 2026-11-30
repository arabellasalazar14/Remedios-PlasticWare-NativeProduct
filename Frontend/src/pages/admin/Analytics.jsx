import { useState, useEffect, useCallback, Fragment } from "react";
import { apiFetch, API_BASE } from "../../services/api";

// ─── helpers ────────────────────────────────────────────────────────────────

const MONTHS = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];

const now = new Date();
const THIS_YEAR  = now.getFullYear();
const THIS_MONTH = now.getMonth() + 1; // 1-based

function yearOptions() {
  const years = [];
  for (let y = THIS_YEAR + 2; y >= THIS_YEAR - 2; y--) years.push(y);
  return years;
}

function fmt(n) {
  return "₱" + Number(n ?? 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function pct(curr, prev) {
  if (!prev || prev === 0) return null;
  return ((curr - prev) / prev * 100).toFixed(1);
}

// ─── MonthPicker ────────────────────────────────────────────────────────────

function MonthPicker({ year, month, onChange }) {
  return (
    <div className="month-picker">
      <select value={month} onChange={e => onChange(year, Number(e.target.value))}>
        <option value={0}>Full Year</option>
        {MONTHS.map((m, i) => (
          <option key={i} value={i + 1}>{m}</option>
        ))}
      </select>
      <select value={year} onChange={e => onChange(Number(e.target.value), month)}>
        {yearOptions().map(y => (
          <option key={y} value={y}>{y}</option>
        ))}
      </select>
    </div>
  );
}

// ─── BestSellingCard (3.1.1) ────────────────────────────────────────────────

const MEDAL = ["#f59e0b", "#94a3b8", "#c97c3a"];
// ─── GoalsKey helpers ────────────────────────────────────────────────────────

const GOALS_KEY = "remedios_goals_v2";   // keyed by "YYYY-MM"

function goalsKey(year, month) {
  return `${GOALS_KEY}_${year}_${String(month).padStart(2, "0")}`;
}

function loadGoals(year, month) {
  try { return JSON.parse(localStorage.getItem(goalsKey(year, month))) ?? {}; }
  catch { return {}; }
}

function saveGoals(year, month, goals) {
  localStorage.setItem(goalsKey(year, month), JSON.stringify(goals));
}

// ─── MetricGoalCard ───────────────────────────────────────────────────────────
// A single goal card: shows target input, actual value, progress bar, status.

function MetricGoalCard({ icon, label, actual, unit, target, onTargetChange }) {
  const hasTarget  = target > 0;
  const pct        = hasTarget ? Math.min(100, Math.round((actual / target) * 100)) : 0;
  const met        = hasTarget && actual >= target;
  const fmtActual  = unit === "currency"
    ? "₱" + Number(actual ?? 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : Number(actual ?? 0).toLocaleString();
  const fmtTarget  = unit === "currency"
    ? "₱" + Number(target ?? 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : Number(target ?? 0).toLocaleString();

  return (
    <div className={`metric-goal-card${met ? " met" : ""}`}>
      <div className="mgc-header">
        <span className="mgc-icon">{icon}</span>
        <span className="mgc-label">{label}</span>
        {met && <span className="mgc-badge">✓ Met</span>}
      </div>

      <div className="mgc-actual">{fmtActual}</div>
      <div className="mgc-sub">actual this period</div>

      <div className="mgc-target-row">
        <label className="mgc-target-label">Target</label>
        <input
          type="number"
          min="0"
          step={unit === "currency" ? "100" : "1"}
          className="mgc-target-input"
          value={target || ""}
          placeholder="Set target…"
          onChange={e => onTargetChange(Number(e.target.value) || 0)}
        />
      </div>

      {hasTarget && (
        <>
          <div className="mgc-bar-wrap">
            <div
              className="mgc-bar"
              style={{
                width: pct + "%",
                background: met ? "#3f5a3f" : pct >= 75 ? "#f59e0b" : "#3b82f6",
              }}
            />
          </div>
          <div className="mgc-pct-row">
            <span className="mgc-pct">{pct}%</span>
            <span className="mgc-remaining">
              {met
                ? `Exceeded by ${unit === "currency" ? "₱" + (actual - target).toLocaleString("en-PH", { minimumFractionDigits: 2 }) : (actual - target).toLocaleString()}`
                : `${unit === "currency" ? "₱" + (target - actual).toLocaleString("en-PH", { minimumFractionDigits: 2 }) : (target - actual).toLocaleString()} to go`
              }
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function ProductThumb({ product }) {
  const [failed, setFailed] = useState(false);
  if (product.image && !failed) {
    return (
      <img
        src={product.image}
        alt={product.product_name}
        className="best-thumb-img"
        onError={() => setFailed(true)}
      />
    );
  }
  return <span className="best-thumb">{(product.product_name ?? "?")[0].toUpperCase()}</span>;
}

function ProductRankList({ products, maxUnits, showMedal = true }) {
  if (products.length === 0) return <li className="an-empty">No data for this period.</li>;
  return products.map((p, i) => {
    const barW = maxUnits > 0 ? Math.round((p.units / maxUnits) * 100) : 0;
    const medalColor = showMedal ? (MEDAL[i] ?? "var(--muted)") : "var(--muted)";
    return (
      <li key={p.product_id ?? i} className="best-item">
        <span className="best-rank" style={{ color: medalColor }}>{i + 1}</span>
        <ProductThumb product={p} />
        <div className="best-info">
          <span className="best-name">{p.product_name ?? "—"}</span>
          <div className="best-bar-wrap">
            <div className="best-bar" style={{ width: barW + "%", background: showMedal ? "#3f5a3f" : "#ef4444" }} />
          </div>
        </div>
        <span className="best-units">{p.units ?? 0} units</span>
      </li>
    );
  });
}

function BestSellingCard() {
  const [year,  setYear]  = useState(THIS_YEAR);
  const [month, setMonth] = useState(THIS_MONTH);
  const [data,  setData]  = useState(null);
  const [err,   setErr]   = useState(null);
  const [loading, setLoading] = useState(false);

  // goals shape: { revenueTarget, unitsTarget, ordersTarget, notes: [{id,text,done}] }
  const [goals,    setGoals]    = useState(() => loadGoals(THIS_YEAR, THIS_MONTH));
  const [goalText, setGoalText] = useState("");

  // summary data for the selected period (revenue, units, completedOrders)
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    setLoading(true);
    setErr(null);
    apiFetch(`${API_BASE}/analytics/top-products?year=${year}&month=${month}`)
      .then(res => setData(res))
      .catch(e  => setErr(e.message))
      .finally(() => setLoading(false));
  }, [year, month]);

  useEffect(() => {
    apiFetch(`${API_BASE}/analytics/summary?year=${year}&month=${month}`)
      .then(res => setSummary(res))
      .catch(() => setSummary(null));
  }, [year, month]);

  // Load goals for the selected period whenever month/year changes
  useEffect(() => {
    setGoals(loadGoals(year, month));
    setGoalText("");
  }, [year, month]);

  // Persist goals whenever they change
  useEffect(() => {
    saveGoals(year, month, goals);
  }, [goals, year, month]);

  const setTarget = (key, val) =>
    setGoals(prev => ({ ...prev, [key]: val }));

  const addNote = () => {
    const text = goalText.trim();
    if (!text) return;
    setGoals(prev => ({
      ...prev,
      notes: [...(prev.notes ?? []), { id: Date.now(), text, done: false }],
    }));
    setGoalText("");
  };
  const toggleNote = id =>
    setGoals(prev => ({
      ...prev,
      notes: (prev.notes ?? []).map(g => g.id === id ? { ...g, done: !g.done } : g),
    }));
  const deleteNote = id =>
    setGoals(prev => ({
      ...prev,
      notes: (prev.notes ?? []).filter(g => g.id !== id),
    }));

  const top5    = (data?.topProducts    ?? []).slice(0, 5);
  const bottom5 = (data?.bottomProducts ?? []).slice(0, 5);
  const maxTop  = Math.max(...top5.map(p => p.units ?? 0), 1);
  const maxBot  = Math.max(...bottom5.map(p => p.units ?? 0), 1);

  const notes     = goals.notes ?? [];
  const doneCount = notes.filter(g => g.done).length;

  const actualRevenue  = summary?.summary?.revenue ?? 0;
  const actualUnits    = summary?.summary?.units ?? 0;
  const actualOrders   = (summary?.orderStatus ?? []).find(s => s.status === "Completed")?.count ?? 0;

  const periodLabel = month === 0
    ? `Full Year ${year}`
    : `${MONTHS[month - 1]} ${year}`;

  return (
    <div className="analytics-card">
      <div className="analytics-card-header">
        <h2>🏆 Best-Selling Products</h2>
        <MonthPicker year={year} month={month}
          onChange={(y, m) => { setYear(y); setMonth(m); }} />
      </div>

      {loading && <p className="an-loading">Loading…</p>}
      {err && <p className="an-error">{err}</p>}

      <div className="best-selling-inner">

        {/* Left column — rankings */}
        <div className="best-rankings-col">
          {!loading && !err && (
            <>
              <p className="an-period-label">Top performers — {periodLabel}</p>
              <ul className="best-list">
                <ProductRankList products={top5} maxUnits={maxTop} showMedal={true} />
              </ul>

              <div className="best-divider">
                <span>⚠ Lowest performers — {periodLabel}</span>
              </div>
              <ul className="best-list">
                <ProductRankList products={bottom5} maxUnits={maxBot} showMedal={false} />
              </ul>
            </>
          )}
        </div>

        {/* Right column — goals */}
        <div className="goals-section">
          <div className="goals-header">
            <h3>Goals — {periodLabel}</h3>
          </div>

          {/* Three metric goals */}
          <div className="metric-goals-grid">
            <MetricGoalCard
              icon="💰"
              label="Revenue"
              actual={actualRevenue}
              unit="currency"
              target={goals.revenueTarget ?? 0}
              onTargetChange={val => setTarget("revenueTarget", val)}
            />
            <MetricGoalCard
              icon="📦"
              label="Units Sold"
              actual={actualUnits}
              unit="number"
              target={goals.unitsTarget ?? 0}
              onTargetChange={val => setTarget("unitsTarget", val)}
            />
            <MetricGoalCard
              icon="✅"
              label="Completed Orders"
              actual={actualOrders}
              unit="number"
              target={goals.ordersTarget ?? 0}
              onTargetChange={val => setTarget("ordersTarget", val)}
            />
          </div>

          {/* Free-text notes */}
          <div className="goals-notes-header">
            <span>Notes</span>
            <span className="goals-count">{doneCount} of {notes.length} done</span>
          </div>
          <div className="goal-add">
            <input
              type="text"
              placeholder="Add a note or task…"
              value={goalText}
              onChange={e => setGoalText(e.target.value)}
              onKeyDown={e => e.key === "Enter" && addNote()}
            />
            <button onClick={addNote}>Add</button>
          </div>
          {notes.length > 0 && (
            <ul className="goal-list">
              {notes.map(g => (
                <li key={g.id} className={`goal-item${g.done ? " done" : ""}`}>
                  <input type="checkbox" checked={g.done} onChange={() => toggleNote(g.id)} />
                  <span className="goal-text">{g.text}</span>
                  <button className="goal-del" onClick={() => deleteNote(g.id)}>×</button>
                </li>
              ))}
            </ul>
          )}
        </div>

      </div>
    </div>
  );
}

// ─── SalesTrendCard (3.1.2) ─────────────────────────────────────────────────

const CHART_W = 600;
const CHART_H = 180;
const PAD_L   = 60;
const PAD_B   = 30;
const PAD_T   = 10;
const INNER_W = CHART_W - PAD_L - 20;
const INNER_H = CHART_H - PAD_B - PAD_T;

function niceMax(val) {
  if (val <= 0) return 1000;
  const mag = Math.pow(10, Math.floor(Math.log10(val)));
  return Math.ceil(val / mag) * mag;
}

function TrendSVG({ points, prevPoints, labels, maxVal }) {
  const n = labels.length;
  if (n === 0) return null;

  const xOf = i => PAD_L + (n === 1 ? INNER_W / 2 : (i / (n - 1)) * INNER_W);
  const yOf = v => PAD_T + INNER_H - (v / maxVal) * INNER_H;

  const toPolyline = pts =>
    pts.map((v, i) => `${xOf(i)},${yOf(v)}`).join(" ");

  const gridYs = [0, 0.25, 0.5, 0.75, 1].map(f => ({
    y: PAD_T + INNER_H - f * INNER_H,
    label: fmt(f * maxVal),
  }));

  return (
    <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} className="trend-svg">
      {/* grid lines */}
      {gridYs.map((g, i) => (
        <g key={i}>
          <line x1={PAD_L} y1={g.y} x2={CHART_W - 20} y2={g.y}
            stroke="#e0e0e0" strokeWidth="1" />
          <text x={PAD_L - 6} y={g.y + 4} textAnchor="end"
            fontSize="10" fill="#8a8f8a">{g.label}</text>
        </g>
      ))}

      {/* previous month line */}
      {prevPoints.some(v => v > 0) && (
        <polyline
          points={toPolyline(prevPoints)}
          fill="none" stroke="#94a3b8" strokeWidth="2"
          strokeDasharray="5 3" />
      )}
      {prevPoints.map((v, i) => v > 0 && (
        <circle key={i} cx={xOf(i)} cy={yOf(v)} r="3" fill="#94a3b8" />
      ))}

      {/* current month line */}
      {points.some(v => v > 0) && (
        <polyline
          points={toPolyline(points)}
          fill="none" stroke="#3f5a3f" strokeWidth="2.5" />
      )}
      {points.map((v, i) => v > 0 && (
        <circle key={i} cx={xOf(i)} cy={yOf(v)} r="4" fill="#3f5a3f" />
      ))}

      {/* x-axis labels */}
      {labels.map((lbl, i) => (
        <text key={i} x={xOf(i)} y={CHART_H - 4}
          textAnchor="middle" fontSize="11" fill="#8a8f8a">
          {lbl}
        </text>
      ))}
    </svg>
  );
}

function SalesTrendCard() {
  const [year,  setYear]  = useState(THIS_YEAR);
  const [month, setMonth] = useState(THIS_MONTH);
  const [mode,  setMode]  = useState("weekly"); // "weekly" | "daily"
  const [data,  setData]  = useState(null);
  const [err,   setErr]   = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    setErr(null);
    apiFetch(`${API_BASE}/analytics/trend?year=${year}&month=${month}`)
      .then(res => setData(res))
      .catch(e  => setErr(e.message))
      .finally(() => setLoading(false));
  }, [year, month]);

  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear  = month === 1 ? year - 1 : year;
  const curLabel  = `${MONTHS[month - 1]} ${year}`;
  const prevLabel = `${MONTHS[prevMonth - 1]} ${prevYear}`;

  let points = [], prevPoints = [], labels = [];

  if (data) {
    if (mode === "weekly") {
      const trend = data.trend ?? [];
      labels      = trend.map((_, i) => `Wk ${i + 1}`);
      points      = trend.map(d => Number(d.revenue ?? 0));
      prevPoints  = trend.map(d => Number(d.previousRevenue ?? 0));
    } else {
      const daily = data.dailyTrend ?? [];
      labels      = daily.map(d => `${d.day}`);
      // show every 5th label to avoid crowding
      labels      = labels.map((l, i) => (Number(l) % 5 === 1 || Number(l) === 1 ? l : ""));
      points      = daily.map(d => Number(d.revenue ?? 0));
      prevPoints  = daily.map(d => Number(d.previousRevenue ?? 0));
    }
  }

  const allVals = [...points, ...prevPoints];
  const maxVal  = niceMax(Math.max(...allVals, 0));
  const noData  = allVals.every(v => v === 0);

  return (
    <div className="analytics-card">
      <div className="analytics-card-header">
        <h2>📈 Sales Trend</h2>
        <MonthPicker year={year} month={month}
          onChange={(y, m) => { setYear(y); setMonth(m); }} />
      </div>

      <div className="trend-view-toggle">
        <button className={mode === "weekly" ? "active" : ""}
          onClick={() => setMode("weekly")}>Weekly</button>
        <button className={mode === "daily"  ? "active" : ""}
          onClick={() => setMode("daily")}>Daily</button>
      </div>

      {loading && <p className="an-loading">Loading…</p>}
      {err     && <p className="an-error">{err}</p>}

      {!loading && !err && data && (
        noData
          ? <p className="an-empty">No sales data for this period.</p>
          : <TrendSVG points={points} prevPoints={prevPoints}
              labels={labels} maxVal={maxVal} />
      )}

      <div className="trend-legend">
        <span className="legend-item">
          <span className="legend-dot" style={{ background: "#3f5a3f" }} />
          {curLabel}
        </span>
        <span className="legend-item">
          <span className="legend-dot" style={{ background: "#94a3b8" }} />
          {prevLabel} <em>(prev)</em>
        </span>
      </div>
    </div>
  );
}

// ─── RevenueStatusCard (3.1.3) ──────────────────────────────────────────────

const PERIOD_OPTS = [
  { value: "thisMonth",  label: "This Month" },
  { value: "lastMonth",  label: "Last Month" },
  { value: "thisYear",   label: "This Year"  },
];

function periodParams(period) {
  const y = THIS_YEAR, m = THIS_MONTH;
  if (period === "thisMonth")  return { year: y, month: m };
  if (period === "lastMonth")  return { year: m === 1 ? y - 1 : y, month: m === 1 ? 12 : m - 1 };
  if (period === "thisYear")   return { year: y, month: 0 };
  return { year: y, month: m };
}

const STATUS_COLORS = {
  Pending:   "#f59e0b",
  Confirmed: "#3b82f6",
  Completed: "#3f5a3f",
  Cancelled: "#ef4444",
};

function DonutChart({ statuses }) {
  const r = 70, cx = 90, cy = 90;
  const circ = 2 * Math.PI * r;
  const total = statuses.reduce((s, st) => s + (st.count ?? 0), 0);

  if (total === 0) return <p className="an-empty">No order data.</p>;

  let offset = 0;
  const slices = statuses.map(st => {
    const frac  = (st.count ?? 0) / total;
    const dash  = frac * circ;
    const gap   = circ - dash;
    const slice = { ...st, dash, gap, offset };
    offset += dash;
    return slice;
  });

  return (
    <div className="donut-wrap">
      <svg viewBox="0 0 180 180" className="donut-svg">
        {slices.map((sl, i) => (
          <circle key={i}
            cx={cx} cy={cy} r={r}
            fill="none"
            stroke={STATUS_COLORS[sl.status] ?? "#ccc"}
            strokeWidth="28"
            strokeDasharray={`${sl.dash} ${sl.gap}`}
            strokeDashoffset={-sl.offset + circ / 4}
            style={{ transform: "rotate(-90deg)", transformOrigin: `${cx}px ${cy}px` }}
          />
        ))}
        <text x={cx} y={cy - 6}  textAnchor="middle" fontSize="22" fontWeight="700" fill="#1d241d">
          {total}
        </text>
        <text x={cx} y={cy + 12} textAnchor="middle" fontSize="10" fill="#6a736a">
          orders
        </text>
      </svg>
      <ul className="status-legend">
        {slices.map((sl, i) => (
          <li key={i}>
            <span className="legend-swatch" style={{ background: STATUS_COLORS[sl.status] ?? "#ccc" }} />
            <span>{sl.status}</span>
            <span className="legend-cnt">{sl.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MetricCard({ title, period, onPeriodChange, value, prevValue, unit }) {
  const change = pct(value, prevValue);
  const isPositive = change !== null && Number(change) >= 0;
  return (
    <div className="metric-card">
      <div className="metric-card-header">
        <span className="metric-title">{title}</span>
        <select value={period} onChange={e => onPeriodChange(e.target.value)} className="metric-period">
          {PERIOD_OPTS.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>
      <div className="metric-value">
        {unit === "currency" ? fmt(value) : (value ?? 0).toLocaleString()}
      </div>
      {change !== null && (
        <div className={`metric-change ${isPositive ? "pos" : "neg"}`}>
          {isPositive ? "▲" : "▼"} {Math.abs(change)}%
          <span className="metric-vs"> vs prev period</span>
        </div>
      )}
    </div>
  );
}

function useSummary(period) {
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(false);
  const [err,     setErr]     = useState(null);

  useEffect(() => {
    const { year, month } = periodParams(period);
    setLoading(true);
    setErr(null);
    apiFetch(`${API_BASE}/analytics/summary?year=${year}&month=${month}`)
      .then(res => setData(res))
      .catch(e  => setErr(e.message))
      .finally(() => setLoading(false));
  }, [period]);

  return { data, loading, err };
}

function RevenueStatusCard() {
  const [revPeriod,   setRevPeriod]   = useState("thisMonth");
  const [unitsPeriod, setUnitsPeriod] = useState("thisMonth");

  const { data: revData,   loading: revLoading }   = useSummary(revPeriod);
  const { data: unitsData, loading: unitsLoading } = useSummary(unitsPeriod);
  const { data: statusData } = useSummary("thisMonth");

  const revSummary   = revData?.summary   ?? {};
  const revPrev      = revData?.previousSummary ?? {};
  const unitsSummary = unitsData?.summary ?? {};
  const unitsPrev    = unitsData?.previousSummary ?? {};

  const orderStatus = statusData?.summary?.orderStatus ?? statusData?.orderStatus ?? [];

  return (
    <div className="analytics-card">
      <h2>💰 Revenue &amp; Order Status</h2>

      <div className="metric-cards">
        <MetricCard
          title="Revenue"
          period={revPeriod}
          onPeriodChange={setRevPeriod}
          value={revSummary.revenue}
          prevValue={revPrev.revenue}
          unit="currency"
        />
        <MetricCard
          title="Units Sold"
          period={unitsPeriod}
          onPeriodChange={setUnitsPeriod}
          value={unitsSummary.units}
          prevValue={unitsPrev.units}
          unit="number"
        />
      </div>

      <div className="donut-section">
        <h3 className="donut-title">Order Status (This Month)</h3>
        {orderStatus.length > 0
          ? <DonutChart statuses={orderStatus} />
          : <p className="an-empty">No order status data.</p>
        }
      </div>
    </div>
  );
}

// ─── ProductAnalytics (3.2.1) ───────────────────────────────────────────────

const PAGE_SIZE = 4;

function ProductAnalytics() {
  const [products,  setProducts]  = useState([]);
  const [loading,   setLoading]   = useState(false);
  const [err,       setErr]       = useState(null);

  const [search,    setSearch]    = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [sortBy,    setSortBy]    = useState("nameAsc");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page,      setPage]      = useState(1);

  const [editId,    setEditId]    = useState(null);
  const [editStock, setEditStock] = useState("");
  const [saving,    setSaving]    = useState(false);
  const [saveErr,   setSaveErr]   = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    setErr(null);
    apiFetch(`${API_BASE}/inventory`)
      .then(res => setProducts(Array.isArray(res) ? res : (res.products ?? [])))
      .catch(e  => setErr(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  // categories
  const categories = ["all", ...new Set(products.map(p => p.category).filter(Boolean))];

  // filter + sort
  const filtered = products
    .filter(p => {
      const q = search.toLowerCase();
      const matchSearch = !q ||
        (p.product_name ?? "").toLowerCase().includes(q) ||
        (p.category ?? "").toLowerCase().includes(q);
      const matchCat    = catFilter === "all" || p.category === catFilter;
      const matchStatus = statusFilter === "all" ||
        (statusFilter === "active"   && (p.status === "active"   || p.status === "Active"))   ||
        (statusFilter === "inactive" && (p.status === "inactive" || p.status === "Inactive"));
      return matchSearch && matchCat && matchStatus;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case "nameAsc":    return (a.product_name ?? "").localeCompare(b.product_name ?? "");
        case "nameDesc":   return (b.product_name ?? "").localeCompare(a.product_name ?? "");
        case "stockAsc":   return (a.stock_quantity ?? 0) - (b.stock_quantity ?? 0);
        case "stockDesc":  return (b.stock_quantity ?? 0) - (a.stock_quantity ?? 0);
        case "priceAsc":   return (a.price ?? 0) - (b.price ?? 0);
        case "priceDesc":  return (b.price ?? 0) - (a.price ?? 0);
        default: return 0;
      }
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage   = Math.min(page, totalPages);
  const pageItems  = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const startEdit = (p) => {
    setEditId(p.product_id);
    setEditStock(String(p.stock_quantity ?? 0));
    setSaveErr(null);
  };

  const cancelEdit = () => { setEditId(null); setSaveErr(null); };

  const saveEdit = async (p) => {
    const qty = parseInt(editStock, 10);
    if (isNaN(qty) || qty < 0) { setSaveErr("Enter a valid non-negative number."); return; }
    setSaving(true);
    setSaveErr(null);
    try {
      await apiFetch(`${API_BASE}/inventory/${p.product_id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...p, stock_quantity: qty }),
      });
      setEditId(null);
      load();
    } catch (e) {
      setSaveErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  const fmtId = id => `PRD-${String(id ?? 0).padStart(3, "0")}`;

  return (
    <div className="analytics-card prod-analytics-wrap">
      <h2>🗃️ Product Analytics</h2>

      <div className="prod-analytics-toolbar">
        <input
          type="search"
          placeholder="Search products…"
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1); }}
          className="prod-search"
        />
        <select value={catFilter} onChange={e => { setCatFilter(e.target.value); setPage(1); }}>
          {categories.map(c => (
            <option key={c} value={c}>{c === "all" ? "All Categories" : c}</option>
          ))}
        </select>
        <select value={sortBy} onChange={e => setSortBy(e.target.value)}>
          <option value="nameAsc">Name A–Z</option>
          <option value="nameDesc">Name Z–A</option>
          <option value="stockAsc">Stock Low–High</option>
          <option value="stockDesc">Stock High–Low</option>
          <option value="priceAsc">Price Low–High</option>
          <option value="priceDesc">Price High–Low</option>
        </select>
        <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1); }}>
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <span className="prod-count">{filtered.length} product{filtered.length !== 1 ? "s" : ""}</span>
      </div>

      {loading && <p className="an-loading">Loading…</p>}
      {err     && <p className="an-error">{err}</p>}

      {!loading && !err && (
        <>
          <div className="prod-analytics-table-wrap">
            <table className="prod-analytics-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Product Name</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.length === 0 && (
                  <tr><td colSpan={7} className="an-empty">No products match your filters.</td></tr>
                )}
                {pageItems.map(p => (
                  <Fragment key={p.product_id}>
                    <tr>
                      <td className="prod-id">{fmtId(p.product_id)}</td>
                      <td>
                        <div className="prod-name-cell">
                          <span className="prod-thumb">
                            {(p.product_name ?? "?")[0].toUpperCase()}
                          </span>
                          <span>{p.product_name}</span>
                        </div>
                      </td>
                      <td>{p.category ?? "—"}</td>
                      <td>{fmt(p.price)}</td>
                      <td>{p.stock_quantity ?? 0}</td>
                      <td>
                        <span className={`prod-status-badge ${(p.status ?? "").toLowerCase() === "active" ? "active" : "inactive"}`}>
                          {p.status ?? "—"}
                        </span>
                      </td>
                      <td>
                        <button
                          className="edit-stock-btn"
                          onClick={() => editId === p.product_id ? cancelEdit() : startEdit(p)}
                        >
                          {editId === p.product_id ? "Cancel" : "Edit Stock"}
                        </button>
                      </td>
                    </tr>
                    {editId === p.product_id && (
                      <tr className="edit-stock-row">
                        <td colSpan={7}>
                          <div className="edit-stock-inline">
                            <label>New Stock Quantity:</label>
                            <input
                              type="number"
                              min="0"
                              value={editStock}
                              onChange={e => setEditStock(e.target.value)}
                              className="edit-stock-input"
                            />
                            <button
                              className="edit-stock-save"
                              onClick={() => saveEdit(p)}
                              disabled={saving}
                            >
                              {saving ? "Saving…" : "Save"}
                            </button>
                            <button className="edit-stock-cancel secondary" onClick={cancelEdit}>
                              Cancel
                            </button>
                            {saveErr && <span className="an-error">{saveErr}</span>}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pagination-bar">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={safePage <= 1}
            >
              ← Previous
            </button>
            <span>Page {safePage} of {totalPages}</span>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
            >
              Next →
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// ─── Main Analytics page ─────────────────────────────────────────────────────

export default function Analytics() {
  const [tab, setTab] = useState("sales");

  return (
    <div className="analytics-page">
      <div id="headerContainer">
        <h1>Analytics</h1>
        <small>Sales performance, trends, and inventory insights</small>
      </div>

      <div className="analytics-tabs">
        <button
          className={`analytics-tab${tab === "sales" ? " active" : ""}`}
          onClick={() => setTab("sales")}
        >
          📊 Sales Overview
        </button>
        <button
          className={`analytics-tab${tab === "products" ? " active" : ""}`}
          onClick={() => setTab("products")}
        >
          🗃️ Product Analytics
        </button>
      </div>

      {tab === "sales" && (
        <div className="analytics-overview">

          {/* Row 1 — Trend (wide) + Revenue/Status (narrower) side by side */}
          <div className="analytics-row-top">
            <div className="analytics-col-trend">
              <SalesTrendCard />
            </div>
            <div className="analytics-col-revenue">
              <RevenueStatusCard />
            </div>
          </div>

          {/* Row 2 — Best sellers + goals full width */}
          <div className="analytics-row-bottom">
            <BestSellingCard />
          </div>

        </div>
      )}

      {tab === "products" && (
        <ProductAnalytics />
      )}
    </div>
  );
}
