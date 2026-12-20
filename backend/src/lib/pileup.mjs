/**
 * Core pileup & hazard intelligence:
 * 1. Detects abrupt deceleration or stationary vehicle risk in low visibility.
 * 2. Computes ahead/behind distances along the highway corridor for trailing vehicles.
 */

export const VEHICLE_TTL_SECONDS = 120; // Stale pings auto-expire after 2 minutes
export const HAZARD_TTL_SECONDS = 300;  // Active hazards auto-expire after 5 minutes

export function evaluateSuddenStop(previousPing, currentPing) {
  if (!previousPing) return null;

  const prevSpeed = Number(previousPing.speedKmh) || 0;
  const currSpeed = Number(currentPing.speedKmh) || 0;
  const visibility = Number(currentPing.visibilityMeters ?? 150);
  const speedDrop = prevSpeed - currSpeed;
  const km = Number(currentPing.progressKm) || 0;

  // Ignore normal parking near corridor origin or destination endpoints
  if (km < 1.5) return null;

  const abruptFogBrake = prevSpeed >= 45 && currSpeed <= 12 && visibility <= 250;
  const extremeHardBrake = speedDrop >= 50 && currSpeed <= 15;

  if (!abruptFogBrake && !extremeHardBrake) {
    return null;
  }

  return {
    type: 'SUDDEN_STOP',
    severity: visibility <= 100 ? 'critical' : 'warning',
    autoDetected: true,
    sourceVehicleId: currentPing.vehicleId,
    sourceLabel: currentPing.label || currentPing.vehicleId,
    progressKm: km,
    lat: currentPing.lat,
    lng: currentPing.lng,
    visibilityMeters: visibility,
    speedDropKmh: Math.round(speedDrop),
    message: `Sudden stop detected (${Math.round(prevSpeed)} → ${Math.round(currSpeed)} km/h) in ${Math.round(visibility)}m visibility.`,
  };
}

/**
 * Returns hazards ahead of the requesting vehicle (within lookaheadKm)
 * sorted by closest distance ahead.
 */
export function filterHazardsAhead(hazards, viewerProgressKm, lookaheadKm = 15, viewerVehicleId = null) {
  const viewerKm = Number(viewerProgressKm);
  if (!Number.isFinite(viewerKm)) {
    return hazards.map((h) => ({ ...h, distanceAheadKm: null }));
  }

  return hazards
    .filter((h) => h.sourceVehicleId !== viewerVehicleId)
    .map((h) => {
      const distanceAheadKm = Number((Number(h.progressKm) - viewerKm).toFixed(2));
      return { ...h, distanceAheadKm };
    })
    .filter((h) => h.distanceAheadKm >= -0.2 && h.distanceAheadKm <= lookaheadKm)
    .sort((a, b) => a.distanceAheadKm - b.distanceAheadKm);
}
