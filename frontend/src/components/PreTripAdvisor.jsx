import React from 'react';
import { Clock, ShieldAlert, Navigation } from 'lucide-react';

export default function PreTripAdvisor({ routeData, loading }) {
  if (loading && !routeData) {
    return (
      <div className="card">
        <p className="muted">Fetching route fog &amp; visibility data...</p>
      </div>
    );
  }
  if (!routeData) return null;

  const advice = routeData.departureAdvice;
  const windows = (routeData.departureWindows || []).slice(0, 6);
  const maxVis = Math.max(100, ...windows.map((w) => w.visibilityMeters));

  return (
    <div className="grid-2">
      <div className="card">
        <h2 className="card-title">
          <span>Route Checkpoints &amp; Fog Risk</span>
          <span className="muted" style={{ fontWeight: 500 }}>
            Source: {routeData.source}
          </span>
        </h2>

        <div className="checkpoint-list">
          {(routeData.checkpoints || []).map((cp) => (
            <div className="checkpoint-row" key={cp.label}>
              <div>
                <div style={{ fontWeight: 600 }}>
                  KM {cp.km} · {cp.label}
                </div>
                <div className="muted">
                  Temp {cp.tempC}°C · Max safe speed {cp.risk.maxSafeSpeedKmh} km/h
                </div>
              </div>
              <span className={`badge ${cp.risk.severity}`}>
                {cp.risk.label} ({cp.visibilityMeters}m)
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Clock size={18} /> Best Departure Window
          </span>
          {advice && (
            <span className="badge safe">Best: {advice.recommendedLabel}</span>
          )}
        </h2>

        {advice && <p style={{ marginTop: 0, lineHeight: 1.5 }}>{advice.reason}</p>}

        <div className="departure-bars">
          {windows.map((w) => {
            const pct = Math.max(14, Math.round((w.visibilityMeters / maxVis) * 100));
            const color =
              w.risk.severity === 'critical'
                ? '#ef4444'
                : w.risk.severity === 'warning'
                ? '#f59e0b'
                : '#10b981';
            return (
              <div className="bar-slot" key={w.label}>
                <div style={{ fontWeight: 700 }}>{w.label.replace(' IST', '')}</div>
                <div className="bar-fill">
                  <div className="bar-inner" style={{ height: `${pct}%`, background: color }} />
                </div>
                <div className="muted" style={{ fontSize: '0.72rem' }}>
                  {w.visibilityMeters}m
                </div>
              </div>
            );
          })}
        </div>

        <h3 style={{ marginTop: 18, marginBottom: 8, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: 6 }}>
          <ShieldAlert size={16} /> Fog Safety Precautions
        </h3>
        <ul style={{ margin: 0, paddingLeft: 18, color: '#cbd5e1', fontSize: '0.85rem', lineHeight: 1.5 }}>
          {(routeData.precautions || []).map((tip) => (
            <li key={tip} style={{ marginBottom: 4 }}>
              {tip}
            </li>
          ))}
        </ul>

        <h3 style={{ marginTop: 16, marginBottom: 8, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Navigation size={16} /> Nearest Safe Pull-Over Bays
        </h3>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {(routeData.safeStops || []).map((stop) => (
            <span className="badge safe" key={stop.name} style={{ textTransform: 'none' }}>
              KM {stop.km}: {stop.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
