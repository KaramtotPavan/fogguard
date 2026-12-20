const ENV_API_BASE = import.meta.env.VITE_API_BASE_URL;
const API_BASE = ENV_API_BASE || '/api';
const CACHE_KEY_PREFIX = 'fogguard_route_cache_v1_';

// Standalone client-side fallback store used only when hosted statically without a backend API
const LOCAL_CORRIDORS = {
  'yamuna-expressway': {
    id: 'yamuna-expressway',
    name: 'Delhi → Agra (Yamuna Expressway)',
    distanceKm: 165,
    checkpoints: [
      { km: 0, label: 'Greater Noida Zero Point', lat: 28.4595, lng: 77.5218 },
      { km: 42, label: 'Jewar Toll Plaza', lat: 28.1268, lng: 77.5582 },
      { km: 85, label: 'Mathura Bajna Stretch', lat: 27.8492, lng: 77.6691 },
      { km: 128, label: 'Vrindavan / Mant Cut', lat: 27.5712, lng: 77.7211 },
      { km: 165, label: 'Agra Ring Road Exit', lat: 27.2046, lng: 78.0342 },
    ],
    safeStops: [
      { km: 42, name: 'Jewar Toll Plaza Lay-by', type: 'Toll & Patrol' },
      { km: 85, name: 'Mile-85 Highway Food Plaza', type: 'Rest Area' },
      { km: 128, name: 'Mathura Trauma & Fuel Stop', type: 'Emergency & Fuel' },
    ],
  },
  'nh44-ambala': {
    id: 'nh44-ambala',
    name: 'Delhi → Ambala (NH-44 GT Road)',
    distanceKm: 200,
    checkpoints: [
      { km: 0, label: 'Singhu Border', lat: 28.8473, lng: 77.1255 },
      { km: 55, label: 'Panipat Elevated Corridor', lat: 29.3909, lng: 76.9635 },
      { km: 115, label: 'Karnal Lake Stretch', lat: 29.6857, lng: 76.9905 },
      { km: 158, label: 'Kurukshetra Pipli', lat: 29.9695, lng: 76.8783 },
      { km: 200, label: 'Ambala Cantt Junction', lat: 30.3358, lng: 76.8439 },
    ],
    safeStops: [
      { km: 55, name: 'Panipat Toll Safe Bay', type: 'Toll & Patrol' },
      { km: 115, name: 'Karnal Oasis Highway Hub', type: 'Rest Area' },
      { km: 158, name: 'Pipli Highway Aid Post', type: 'Emergency & Fuel' },
    ],
  },
  'nh27-lucknow': {
    id: 'nh27-lucknow',
    name: 'Lucknow → Kanpur (NH-27)',
    distanceKm: 85,
    checkpoints: [
      { km: 0, label: 'Shaheed Path Lucknow', lat: 26.7844, lng: 80.8927 },
      { km: 25, label: 'Banthra Open Plains', lat: 26.7011, lng: 80.8184 },
      { km: 48, label: 'Nawabganj Bird Sanctuary Stretch', lat: 26.6151, lng: 80.6542 },
      { km: 68, label: 'Unnao Bypass', lat: 26.5464, lng: 80.4879 },
      { km: 85, label: 'Kanpur Ganga Bridge Approach', lat: 26.4699, lng: 80.3519 },
    ],
    safeStops: [
      { km: 25, name: 'Nawabganj Toll Plaza', type: 'Toll & Patrol' },
      { km: 68, name: 'Unnao Highway Rest Stop', type: 'Rest Area' },
    ],
  },
};

const fallbackVehicles = new Map();
const fallbackHazards = new Map();

function classifyVis(vis) {
  if (vis <= 75) return { level: 'DENSE_FOG', label: 'Dense Fog', maxSafeSpeedKmh: 35, severity: 'critical' };
  if (vis <= 250) return { level: 'MODERATE_FOG', label: 'Moderate Fog', maxSafeSpeedKmh: 55, severity: 'warning' };
  return { level: 'CLEAR', label: 'Clear', maxSafeSpeedKmh: 90, severity: 'safe' };
}

async function fallbackRouteVisibility(corridorId, simulateFog, customRoute) {
  let corridor = LOCAL_CORRIDORS[corridorId] || LOCAL_CORRIDORS['yamuna-expressway'];
  if (customRoute?.from && customRoute?.to) {
    corridor = {
      id: `custom-${customRoute.from}-${customRoute.to}`,
      name: `${customRoute.from} → ${customRoute.to} (Custom Route)`,
      distanceKm: 240,
      checkpoints: [0, 60, 120, 180, 240].map((km, i) => ({
        km,
        label: i === 0 ? customRoute.from : i === 4 ? customRoute.to : `Mid-Route Stretch ${i}`,
        lat: 28.5 - i * 0.4,
        lng: 77.2 - i * 0.35,
      })),
      safeStops: [
        { km: 60, name: `${customRoute.from} Highway Bay`, type: 'Rest Area' },
        { km: 180, name: `${customRoute.to} Toll Plaza`, type: 'Toll & Patrol' },
      ],
    };
  }

  let source = simulateFog ? 'simulated-dense-fog' : 'open-meteo-live';
  let checkpoints = [];
  if (!simulateFog) {
    try {
      const hour = new Date().getHours();
      const res = await Promise.all(
        corridor.checkpoints.map((cp) =>
          fetch(`https://api.open-meteo.com/v1/forecast?latitude=${cp.lat}&longitude=${cp.lng}&hourly=temperature_2m,visibility&forecast_days=1&timezone=Asia%2FKolkata`).then((r) => r.json())
        )
      );
      checkpoints = corridor.checkpoints.map((cp, idx) => {
        const vis = Math.round(res[idx]?.hourly?.visibility?.[hour] ?? 600);
        const tempC = Number((res[idx]?.hourly?.temperature_2m?.[hour] ?? 12).toFixed(1));
        return { ...cp, visibilityMeters: vis, tempC, risk: classifyVis(vis) };
      });
    } catch {
      source = 'offline-fallback';
    }
  }
  if (!checkpoints.length) {
    const simVis = simulateFog ? [420, 65, 40, 140, 520] : [950, 480, 230, 520, 880];
    checkpoints = corridor.checkpoints.map((cp, i) => {
      const vis = simVis[i % 5];
      return { ...cp, visibilityMeters: vis, tempC: simulateFog ? 6.5 : 13.0, risk: classifyVis(vis) };
    });
  }

  const baseHour = new Date().getHours();
  const departureWindows = Array.from({ length: 6 }, (_, offset) => {
    const h = (baseHour + offset) % 24;
    const vis = h >= 4 && h <= 8 ? 50 : offset === 0 && simulateFog ? 900 : 650;
    return {
      offsetHours: offset,
      label: `${String(h).padStart(2, '0')}:00 IST`,
      visibilityMeters: vis,
      tempC: 11,
      risk: classifyVis(vis),
    };
  });
  const best = departureWindows.reduce((a, b) => (b.visibilityMeters > a.visibilityMeters ? b : a));
  const minVis = Math.min(...checkpoints.map((c) => c.visibilityMeters));
  const overallRisk = classifyVis(minVis);
  return {
    corridorId: corridor.id,
    corridorName: corridor.name,
    distanceKm: corridor.distanceKm,
    source,
    minVisibilityMeters: minVis,
    overallRisk,
    checkpoints,
    safeStops: corridor.safeStops,
    precautions: [
      'Visibility under 75m: keep speed under 35 km/h or pull completely off the carriageway at a marked safe bay.',
      'Use low-beam headlights and fog lamps only; do NOT drive with hazard blinkers on.',
      'Keep a minimum 4-second following gap and track the left-edge road markings.',
    ],
    departureAdvice: {
      recommendedLabel: best.label,
      recommendedVisibilityMeters: best.visibilityMeters,
      reason: `Conditions at ${best.label} offer the clearest corridor visibility (${best.visibilityMeters}m).`,
    },
    departureWindows,
  };
}

export function saveOfflineRouteCache(corridorId, data) {
  try {
    localStorage.setItem(
      `${CACHE_KEY_PREFIX}${corridorId}`,
      JSON.stringify({ ...data, cachedAt: new Date().toISOString() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadOfflineRouteCache(corridorId) {
  try {
    const raw = localStorage.getItem(`${CACHE_KEY_PREFIX}${corridorId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function fetchCorridors() {
  try {
    return await request('/route-visibility?list=true');
  } catch {
    return {
      corridors: Object.values(LOCAL_CORRIDORS).map(({ id, name, distanceKm }) => ({
        id,
        name,
        distanceKm,
      })),
    };
  }
}

export async function fetchRouteVisibility(corridorId, simulateFog, customRoute = null) {
  const params = new URLSearchParams({
    corridorId,
    simulateFog: String(simulateFog),
  });
  if (customRoute?.from && customRoute?.to) {
    params.set('from', customRoute.from);
    params.set('to', customRoute.to);
  }
  try {
    const data = await request(`/route-visibility?${params.toString()}`);
    saveOfflineRouteCache(corridorId, data);
    return data;
  } catch {
    const data = await fallbackRouteVisibility(corridorId, simulateFog, customRoute);
    saveOfflineRouteCache(corridorId, data);
    return data;
  }
}

export async function resetCorridorDemo(payload) {
  try {
    return await request('/reset', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    const pk = `${payload.corridorId}#${(payload.convoyCode || '').toUpperCase()}`;
    fallbackVehicles.delete(pk);
    fallbackHazards.delete(pk);
    return { partitionKey: pk, clearedVehicles: 1, clearedHazards: 1 };
  }
}

export async function sendTelemetry(payload) {
  try {
    return await request('/telemetry', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    const pk = `${payload.corridorId}#${(payload.convoyCode || '').toUpperCase()}`;
    if (!fallbackVehicles.has(pk)) fallbackVehicles.set(pk, new Map());
    const prev = fallbackVehicles.get(pk).get(payload.vehicleId);
    const curr = { ...payload, progressKm: Number(payload.progressKm), speedKmh: Number(payload.speedKmh) };
    fallbackVehicles.get(pk).set(payload.vehicleId, curr);

    let hazard = null;
    if (prev && prev.speedKmh >= 45 && curr.speedKmh <= 12 && (curr.visibilityMeters ?? 50) <= 250) {
      if (!fallbackHazards.has(pk)) fallbackHazards.set(pk, new Map());
      const hazardId = `AUTO-${curr.vehicleId}`;
      hazard = {
        hazardId,
        type: 'SUDDEN_STOP',
        severity: 'critical',
        sourceVehicleId: curr.vehicleId,
        progressKm: curr.progressKm,
        message: `Sudden stop detected (${Math.round(prev.speedKmh)} → ${Math.round(curr.speedKmh)} km/h) in ${Math.round(curr.visibilityMeters || 45)}m visibility.`,
        createdAt: new Date().toISOString(),
      };
      fallbackHazards.get(pk).set(hazardId, hazard);
    }
    return { vehicle: curr, autoHazardTriggered: Boolean(hazard), hazard };
  }
}

export async function fetchCorridorStatus({ corridorId, convoyCode, progressKm, vehicleId }) {
  const params = new URLSearchParams({
    corridorId,
    progressKm: String(progressKm),
    vehicleId,
  });
  if (convoyCode) params.set('convoyCode', convoyCode);
  try {
    return await request(`/corridor-status?${params.toString()}`);
  } catch {
    const pk = `${corridorId}#${(convoyCode || '').toUpperCase()}`;
    const vehicles = [...(fallbackVehicles.get(pk)?.values() || [])];
    const hazards = [...(fallbackHazards.get(pk)?.values() || [])];
    const viewerKm = Number(progressKm);
    const hazardsAhead = hazards
      .filter((h) => h.sourceVehicleId !== vehicleId)
      .map((h) => ({ ...h, distanceAheadKm: Number((h.progressKm - viewerKm).toFixed(2)) }))
      .filter((h) => h.distanceAheadKm >= -0.2 && h.distanceAheadKm <= 20);
    return { corridorId, vehicles, hazards, hazardsAhead };
  }
}

export async function reportHazard(payload) {
  try {
    return await request('/report', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    const pk = `${payload.corridorId}#${(payload.convoyCode || '').toUpperCase()}`;
    if (!fallbackHazards.has(pk)) fallbackHazards.set(pk, new Map());
    const hazard = {
      hazardId: `MAN-${Date.now()}`,
      type: payload.type || 'DENSE_FOG_PATCH',
      severity: 'critical',
      sourceVehicleId: payload.vehicleId || 'DRIVER',
      progressKm: Number(payload.progressKm || 50),
      message: `${(payload.type || 'Hazard').replace('_', ' ')} reported ahead.`,
      createdAt: new Date().toISOString(),
    };
    fallbackHazards.get(pk).set(hazard.hazardId, hazard);
    return { hazard };
  }
}

export async function triggerSosAlert(payload) {
  try {
    return await request('/sos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    return {
      snsReceipt: {
        mode: 'local-simulated-sns',
        message: `FOGGUARD SOS ALERT | Corridor: ${payload.corridorId} | KM ${payload.progressKm} | Visibility: ${payload.visibilityMeters || 40}m`,
      },
    };
  }
}
