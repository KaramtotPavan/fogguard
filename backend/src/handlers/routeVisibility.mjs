import { buildCustomCorridor, getCorridor, listCorridors } from '../lib/corridors.mjs';
import { getQueryParams, jsonResponse } from '../lib/http.mjs';
import { analyzeCorridorVisibility } from '../lib/weather.mjs';

async function geocodePlace(name, fetchImpl = globalThis.fetch) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=en&format=json`;
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Geocode HTTP ${res.status}`);
  const data = await res.json();
  const hit = data?.results?.[0];
  if (!hit) throw new Error(`Location not found: ${name}`);
  return { name: hit.name, lat: hit.latitude, lng: hit.longitude };
}

/**
 * GET /route-visibility?corridorId=yamuna-expressway&simulateFog=true
 * Optional custom route: ?from=Delhi&to=Jaipur
 */
export async function handler(event) {
  const params = getQueryParams(event);
  if (params.list === 'true') {
    return jsonResponse(200, { corridors: listCorridors() });
  }

  let corridor;
  if (params.from && params.to) {
    try {
      const [origin, dest] = await Promise.all([
        geocodePlace(params.from),
        geocodePlace(params.to),
      ]);
      corridor = buildCustomCorridor(origin, dest);
    } catch {
      // Fallback coordinates if offline/sandboxed
      corridor = buildCustomCorridor(
        { name: params.from, lat: 28.6139, lng: 77.209 },
        { name: params.to, lat: 27.1767, lng: 78.0081 }
      );
    }
  } else {
    corridor = getCorridor(params.corridorId);
  }

  const simulateFog = params.simulateFog === 'true';
  const analysis = await analyzeCorridorVisibility(corridor, { simulateFog });
  return jsonResponse(200, analysis);
}

/**
 * EventBridge scheduled monitor that checks visibility across all corridors.
 */
export async function scheduledRefresh() {
  const corridors = listCorridors();
  const summaries = await Promise.all(
    corridors.map(async (c) => {
      const res = await analyzeCorridorVisibility(getCorridor(c.id));
      return {
        corridorId: res.corridorId,
        minVisibilityMeters: res.minVisibilityMeters,
        risk: res.overallRisk.level,
      };
    })
  );
  return { checkedAt: new Date().toISOString(), summaries };
}
