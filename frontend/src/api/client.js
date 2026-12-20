const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';
const CACHE_KEY_PREFIX = 'fogguard_route_cache_v1_';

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
  return request('/route-visibility?list=true');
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
  const data = await request(`/route-visibility?${params.toString()}`);
  saveOfflineRouteCache(corridorId, data);
  return data;
}

export async function resetCorridorDemo(payload) {
  return request('/reset', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function sendTelemetry(payload) {
  return request('/telemetry', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchCorridorStatus({ corridorId, convoyCode, progressKm, vehicleId }) {
  const params = new URLSearchParams({
    corridorId,
    progressKm: String(progressKm),
    vehicleId,
  });
  if (convoyCode) params.set('convoyCode', convoyCode);
  return request(`/corridor-status?${params.toString()}`);
}

export async function reportHazard(payload) {
  return request('/report', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function triggerSosAlert(payload) {
  return request('/sos', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
