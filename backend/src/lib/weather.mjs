/**
 * Fetches live visibility/temperature forecasts from Open-Meteo (free, no key)
 * and computes highway fog risk + safest departure time window.
 */

import { classifyVisibility, getFogPrecautions } from './corridors.mjs';

const SIMULATED_CHECKPOINT_VISIBILITY = [420, 65, 40, 140, 520];

function buildSimulatedHourly(baseHour = new Date().getHours()) {
  const slots = [];
  for (let offset = 0; offset < 12; offset++) {
    const hour = (baseHour + offset) % 24;
    // Early morning (04:00 - 08:00) has thickest winter fog; midday clears up
    let visibilityMeters = 900;
    if (hour >= 4 && hour <= 7) visibilityMeters = 45;
    else if (hour >= 8 && hour <= 9) visibilityMeters = 180;
    else if (hour >= 22 || hour <= 3) visibilityMeters = 110;
    const tempC = hour >= 11 && hour <= 16 ? 19 : 7;
    slots.push({
      offsetHours: offset,
      label: `${String(hour).padStart(2, '0')}:00 IST`,
      visibilityMeters,
      tempC,
      risk: classifyVisibility(visibilityMeters),
    });
  }
  return slots;
}

async function fetchOpenMeteoPoint(lat, lng, fetchImpl) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
    `&hourly=temperature_2m,visibility,weather_code&forecast_days=1&timezone=Asia%2FKolkata`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetchImpl(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function pickRecommendedDeparture(hourlyWindows) {
  if (!hourlyWindows.length) return null;
  const best = hourlyWindows.reduce((acc, cur) =>
    cur.visibilityMeters > acc.visibilityMeters ? cur : acc
  );
  const current = hourlyWindows[0];
  return {
    leaveNowRisk: current.risk,
    recommendedLabel: best.label,
    recommendedVisibilityMeters: best.visibilityMeters,
    reason:
      current.visibilityMeters < 200 && best.offsetHours > 0
        ? `Dense fog currently limits visibility to ${current.visibilityMeters}m. Delaying until ${best.label} improves visibility to ${best.visibilityMeters}m.`
        : `Conditions at ${best.label} offer the clearest corridor visibility (${best.visibilityMeters}m).`,
  };
}

export async function analyzeCorridorVisibility(
  corridor,
  { simulateFog = false, fetchImpl = globalThis.fetch } = {}
) {
  let source = 'open-meteo-live';
  let checkpointForecasts = [];
  let departureWindows = [];

  if (simulateFog || typeof fetchImpl !== 'function') {
    source = simulateFog ? 'simulated-dense-fog' : 'offline-fallback';
  } else {
    try {
      const results = await Promise.all(
        corridor.checkpoints.map((cp) => fetchOpenMeteoPoint(cp.lat, cp.lng, fetchImpl))
      );
      const currentHour = new Date().getHours();
      checkpointForecasts = corridor.checkpoints.map((cp, idx) => {
        const hourly = results[idx]?.hourly || {};
        const vis = Math.round(hourly.visibility?.[currentHour] ?? 600);
        const tempC = Number((hourly.temperature_2m?.[currentHour] ?? 12).toFixed(1));
        return {
          ...cp,
          visibilityMeters: vis,
          tempC,
          risk: classifyVisibility(vis),
        };
      });

      const midHourly = results[Math.floor(results.length / 2)]?.hourly;
      if (midHourly?.visibility?.length) {
        for (let offset = 0; offset < 12; offset++) {
          const idx = (currentHour + offset) % midHourly.visibility.length;
          const vis = Math.round(midHourly.visibility[idx] ?? 500);
          const tempC = Number((midHourly.temperature_2m?.[idx] ?? 12).toFixed(1));
          const displayHour = (currentHour + offset) % 24;
          departureWindows.push({
            offsetHours: offset,
            label: `${String(displayHour).padStart(2, '0')}:00 IST`,
            visibilityMeters: vis,
            tempC,
            risk: classifyVisibility(vis),
          });
        }
      }
    } catch {
      source = 'offline-fallback';
    }
  }

  if (checkpointForecasts.length === 0) {
    checkpointForecasts = corridor.checkpoints.map((cp, idx) => {
      const vis = simulateFog
        ? SIMULATED_CHECKPOINT_VISIBILITY[idx % SIMULATED_CHECKPOINT_VISIBILITY.length]
        : [950, 480, 230, 520, 880][idx % 5];
      return {
        ...cp,
        visibilityMeters: vis,
        tempC: simulateFog ? 6.5 : 13.0,
        risk: classifyVisibility(vis),
      };
    });
    departureWindows = buildSimulatedHourly();
  }

  const minVisibilityMeters = Math.min(
    ...checkpointForecasts.map((cp) => cp.visibilityMeters)
  );
  const overallRisk = classifyVisibility(minVisibilityMeters);

  return {
    corridorId: corridor.id,
    corridorName: corridor.name,
    distanceKm: corridor.distanceKm,
    source,
    minVisibilityMeters,
    overallRisk,
    checkpoints: checkpointForecasts,
    safeStops: corridor.safeStops,
    precautions: getFogPrecautions(overallRisk.severity),
    departureAdvice: pickRecommendedDeparture(departureWindows),
    departureWindows,
    generatedAt: new Date().toISOString(),
  };
}
