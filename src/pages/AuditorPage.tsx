import { useEffect, useId, useMemo, useState } from "react";
import { api, ApiError } from "../api";
import type { AuditorDashboardResponse, DailyOccupancyPoint } from "../types";

interface AuditorPageProps {
  token: string;
  onUnauthorized: () => void;
}

function SevenDayChart({ history }: { history: DailyOccupancyPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxCapacity = 24;
  const chartWidth = 640;
  const chartHeight = 240;
  const padLeft = 38;
  const padRight = 16;
  const padTop = 20;
  const padBottom = 42;
  const plotW = chartWidth - padLeft - padRight;
  const plotH = chartHeight - padTop - padBottom;
  const slotW = plotW / Math.max(history.length, 1);
  const barW = Math.min(44, slotW * 0.56);

  return (
    <figure className="chart-figure">
      <div className="chart-header">
        <div>
          <h2>7-Day Storage Occupancy &amp; Free Capacity</h2>
          <p className="muted-text">
            Daily occupied vs. free storage bays (out of 24 total bays)
          </p>
        </div>
        <div className="legend-bar">
          <div className="legend-item">
            <span className="legend-dot dot-occupied" aria-hidden="true" />
            <span>Occupied</span>
          </div>
          <div className="legend-item">
            <span className="legend-dot dot-free" aria-hidden="true" />
            <span>Free</span>
          </div>
        </div>
      </div>

      <div className="chart-svg-wrap">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          role="img"
          aria-label="Bar chart of occupied and free storage locations over the past 7 days"
          className="occupancy-svg"
        >
          {[0, 6, 12, 18, 24].map((tick) => {
            const y = padTop + plotH - (tick / maxCapacity) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={chartWidth - padRight}
                  y2={y}
                  stroke="#E5E2D9"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="svg-axis-text"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {history.map((point, idx) => {
            const x = padLeft + idx * slotW + (slotW - barW) / 2;
            const occH = (point.occupied_count / maxCapacity) * plotH;
            const freeH = (point.free_count / maxCapacity) * plotH;
            const occY = padTop + plotH - occH;
            const freeY = occY - freeH;
            const shortDate = point.date.slice(5);
            const isToday = idx === history.length - 1;
            const isHovered = hoveredIdx === idx;

            return (
              <g
                key={point.date}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <rect
                  x={x}
                  y={freeY}
                  width={barW}
                  height={Math.max(freeH, 0)}
                  fill={isHovered ? "#34D399" : "#A7F3D0"}
                  stroke="#059669"
                  strokeWidth={1}
                  rx={2}
                />
                <rect
                  x={x}
                  y={occY}
                  width={barW}
                  height={Math.max(occH, 0)}
                  fill={isHovered ? "#DC2626" : "#EF4444"}
                  stroke="#B91C1C"
                  strokeWidth={1}
                  rx={2}
                />
                <text
                  x={x + barW / 2}
                  y={padTop + plotH + 16}
                  textAnchor="middle"
                  className={`svg-axis-text ${isToday ? "svg-axis-today" : ""}`}
                >
                  {isToday ? `${shortDate} (Now)` : shortDate}
                </text>
                <text
                  x={x + barW / 2}
                  y={Math.max(occY - 4, padTop + 11)}
                  textAnchor="middle"
                  className="svg-bar-value"
                >
                  {point.occupied_count}/{point.free_count}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <figcaption className="chart-caption">
        Labels above occupied segments show <code>occupied/free</code> bays. Historical
        snapshots cover the 6 preceding days; today updates live with warehouse stock.
      </figcaption>
    </figure>
  );
}

export function AuditorPage({ token, onUnauthorized }: AuditorPageProps) {
  const [data, setData] = useState<AuditorDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const searchId = useId();
  const tableTitleId = useId();

  useEffect(() => {
    let active = true;
    api
      .getAuditorDashboard(token)
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load auditor dashboard."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, onUnauthorized]);

  const filteredPallets = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = data?.pallets ?? [];
    if (!q) return list;
    return list.filter(
      (p) =>
        p.location_code.toLowerCase().includes(q) ||
        p.pallet_number.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.item_name.toLowerCase().includes(q)
    );
  }, [data, query]);

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 id="page-heading" tabIndex={-1} className="page-title">
            Auditor Dashboard
          </h1>
          <p className="page-subtitle">
            Current storage utilization, 7-day capacity history, and pallet inspection
          </p>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="panel loading-panel">Loading audit metrics…</div>
      ) : data ? (
        <div className="stack-lg">
          <div className="kpi-grid">
            <div className="panel kpi-card">
              <span className="field-kicker">Occupied Bays</span>
              <span className="kpi-value mono text-occupied">
                {data.summary.occupied_count}
                <span className="kpi-total"> / {data.summary.total_storage}</span>
              </span>
            </div>
            <div className="panel kpi-card">
              <span className="field-kicker">Free Bays</span>
              <span className="kpi-value mono text-free">
                {data.summary.free_count}
                <span className="kpi-total"> / {data.summary.total_storage}</span>
              </span>
            </div>
            <div className="panel kpi-card">
              <span className="field-kicker">Occupancy Rate</span>
              <span className="kpi-value mono">
                {data.summary.occupancy_rate}%
              </span>
            </div>
          </div>

          <section className="panel" aria-label="Occupancy history chart">
            <SevenDayChart history={data.history} />
            <p className="history-definition">{data.history_definition}</p>
          </section>

          <section className="panel" aria-labelledby={tableTitleId}>
            <div className="table-toolbar">
              <div>
                <h2 id={tableTitleId}>Current Stocked Pallets</h2>
                <p className="muted-text">
                  Showing {filteredPallets.length} of {data.pallets.length} stored pallets
                </p>
              </div>
              <search className="table-search">
                <label htmlFor={searchId} className="visually-hidden">
                  Filter pallets by location, pallet number, barcode, or item
                </label>
                <input
                  id={searchId}
                  type="search"
                  placeholder="Filter location, pallet, barcode, item…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </search>
            </div>

            {filteredPallets.length === 0 ? (
              <p className="muted-text">No stocked pallets match the current filter.</p>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby={tableTitleId}
                className="table-wrapper"
              >
                <table className="data-table pallets-table">
                  <caption className="visually-hidden">
                    Currently stocked warehouse pallets
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Bay</th>
                      <th scope="col">Pallet #</th>
                      <th scope="col">Barcode</th>
                      <th scope="col">Item / Product</th>
                      <th scope="col">Quantity</th>
                      <th scope="col">Loaded At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPallets.map((pallet) => (
                      <tr key={pallet.id}>
                        <th scope="row" className="mono">
                          {pallet.location_code}
                        </th>
                        <td className="mono" data-label="Pallet #">
                          {pallet.pallet_number}
                        </td>
                        <td className="mono" data-label="Barcode">
                          {pallet.barcode}
                        </td>
                        <td data-label="Item / Product">{pallet.item_name}</td>
                        <td className="mono" data-label="Quantity">
                          {pallet.quantity}
                        </td>
                        <td className="mono" data-label="Loaded At">
                          {new Date(pallet.loaded_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
