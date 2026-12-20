import React from 'react';

const SEVERITY_COLORS = {
  safe: '#10b981',
  warning: '#f59e0b',
  critical: '#ef4444',
};

/**
 * Interactive SVG highway corridor radar that works reliably both online and offline.
 * Visualizes fog density stretches, safe pull-over bays, active convoy vehicles, and live hazards.
 */
export default function CorridorMap({ routeData, vehicles = [], hazards = [], myVehicleId }) {
  if (!routeData) return null;

  const totalKm = routeData.distanceKm || 165;
  const width = 760;
  const height = 220;
  const padX = 52;
  const trackY = 104;
  const usableW = width - padX * 2;
  const xForKm = (km) => padX + (Math.max(0, Math.min(totalKm, km)) / totalKm) * usableW;

  const checkpoints = routeData.checkpoints || [];
  const safeStops = routeData.safeStops || [];

  return (
    <div className="card">
      <div className="card-title">
        <span>Live Corridor Visibility &amp; Convoy Radar</span>
        <span className={`badge ${routeData.overallRisk?.severity || 'safe'}`}>
          {routeData.overallRisk?.label || 'Clear'} · Min {routeData.minVisibilityMeters}m
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', background: '#09101f', borderRadius: 12 }}
        role="img"
        aria-label="Highway corridor visibility and vehicle radar"
      >
        {/* Colored highway segments based on checkpoint fog risk */}
        {checkpoints.slice(0, -1).map((cp, idx) => {
          const next = checkpoints[idx + 1];
          const x1 = xForKm(cp.km);
          const x2 = xForKm(next.km);
          const worstSeverity =
            cp.risk.severity === 'critical' || next.risk.severity === 'critical'
              ? 'critical'
              : cp.risk.severity === 'warning' || next.risk.severity === 'warning'
              ? 'warning'
              : 'safe';
          return (
            <g key={cp.km}>
              <line
                x1={x1}
                y1={trackY}
                x2={x2}
                y2={trackY}
                stroke={SEVERITY_COLORS[worstSeverity]}
                strokeWidth="12"
                strokeLinecap="round"
                opacity="0.35"
              />
              <line
                x1={x1}
                y1={trackY}
                x2={x2}
                y2={trackY}
                stroke={SEVERITY_COLORS[worstSeverity]}
                strokeWidth="4"
              />
            </g>
          );
        })}

        {/* Safe pull-over stops */}
        {safeStops.map((stop) => {
          const sx = xForKm(stop.km);
          return (
            <g key={stop.name}>
              <rect x={sx - 7} y={trackY + 20} width="14" height="14" rx="3" fill="#0284c7" />
              <text x={sx} y={trackY + 50} textAnchor="middle" fill="#7dd3fc" fontSize="9.5">
                {stop.name.split(' ').slice(0, 2).join(' ')}
              </text>
            </g>
          );
        })}

        {/* Route checkpoints */}
        {checkpoints.map((cp, idx) => {
          const cx = xForKm(cp.km);
          const color = SEVERITY_COLORS[cp.risk?.severity || 'safe'];
          return (
            <g key={cp.label}>
              <circle cx={cx} cy={trackY} r="7" fill="#0f172a" stroke={color} strokeWidth="3" />
              <text
                x={cx}
                y={idx % 2 === 0 ? trackY - 22 : trackY - 38}
                textAnchor="middle"
                fill="#cbd5e1"
                fontSize="10"
                fontWeight="600"
              >
                KM {cp.km} ({cp.visibilityMeters}m)
              </text>
            </g>
          );
        })}

        {/* Active convoy vehicles */}
        {vehicles.map((v, idx) => {
          const vx = xForKm(v.progressKm);
          const isMe = v.vehicleId === myVehicleId;
          const vy = trackY + (idx % 2 === 0 ? -12 : 12);
          return (
            <g key={v.vehicleId}>
              <circle
                cx={vx}
                cy={vy}
                r="8"
                fill={isMe ? '#38bdf8' : '#a78bfa'}
                stroke="#ffffff"
                strokeWidth="2"
              />
              <text x={vx} y={vy + 22} textAnchor="middle" fill="#e2e8f0" fontSize="9.5" fontWeight="700">
                {v.label} ({Math.round(v.speedKmh)} km/h)
              </text>
            </g>
          );
        })}

        {/* Active hazards */}
        {hazards.map((h) => {
          const hx = xForKm(h.progressKm);
          return (
            <g key={h.hazardId}>
              <polygon
                points={`${hx},${trackY - 28} ${hx - 10},${trackY - 10} ${hx + 10},${trackY - 10}`}
                fill="#ef4444"
                stroke="#fef2f2"
                strokeWidth="1.5"
              />
              <text x={hx} y={trackY - 33} textAnchor="middle" fill="#fca5a5" fontSize="10" fontWeight="800">
                ⚠ {h.type.replace('_', ' ')}
              </text>
            </g>
          );
        })}
      </svg>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 12 }} className="muted">
        <span>🟢 Clear (&gt;250m)</span>
        <span>🟠 Moderate Fog (75–250m)</span>
        <span>🔴 Dense Fog (&lt;75m)</span>
        <span>🟦 Safe Pull-Over Bay</span>
        <span>🔺 Live Pileup / Hazard Alert</span>
      </div>
    </div>
  );
}
