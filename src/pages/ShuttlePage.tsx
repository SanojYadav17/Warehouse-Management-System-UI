import { useEffect, useState } from "react";
import { BatteryCharging, Cpu } from "lucide-react";
import { api, ApiError } from "../api";
import type { ShuttleInfo } from "../types";

interface ShuttlePageProps {
  token: string;
  onUnauthorized: () => void;
}

export function ShuttlePage({ token, onUnauthorized }: ShuttlePageProps) {
  const [shuttle, setShuttle] = useState<ShuttleInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getShuttle(token)
      .then((data) => {
        if (!active) return;
        setShuttle(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(
          err instanceof Error ? err.message : "Failed to load shuttle status."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, onUnauthorized]);

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 id="page-heading" tabIndex={-1} className="page-title">
            Shuttle Status
          </h1>
          <p className="page-subtitle">
            Database-backed telemetry for the floor transfer shuttle
          </p>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="panel loading-panel">Loading shuttle status…</div>
      ) : shuttle ? (
        <section className="panel shuttle-card" aria-label="Shuttle telemetry">
          <div className="shuttle-top">
            <div className="shuttle-identity">
              <span className="shuttle-icon" aria-hidden="true">
                <Cpu size={20} />
              </span>
              <div>
                <span className="field-kicker">Shuttle Identifier</span>
                <h2 className="shuttle-id mono">{shuttle.identifier}</h2>
              </div>
            </div>
            <span className="status-badge badge-free">{shuttle.status}</span>
          </div>

          <div className="shuttle-metrics">
            <div className="metric-block">
              <div className="metric-label-row">
                <span className="metric-label">
                  <BatteryCharging size={15} aria-hidden="true" />
                  <span>Battery Level</span>
                </span>
                <span className="metric-value mono">
                  {shuttle.battery_percentage}%
                </span>
              </div>
              <progress
                className="battery-progress"
                max={100}
                value={shuttle.battery_percentage}
                aria-label={`Shuttle battery percentage: ${shuttle.battery_percentage}%`}
              />
            </div>

            <dl className="detail-list">
              <div className="detail-row">
                <dt>Operational Status</dt>
                <dd className="mono">{shuttle.status}</dd>
              </div>
              <div className="detail-row">
                <dt>Last Recorded Update</dt>
                <dd className="mono">
                  {new Date(shuttle.updated_at).toLocaleString()}
                </dd>
              </div>
            </dl>
          </div>
        </section>
      ) : null}
    </div>
  );
}
