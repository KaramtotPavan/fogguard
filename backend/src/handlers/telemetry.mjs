import { getCorridor, interpolateCorridorPosition } from '../lib/corridors.mjs';
import { jsonResponse, parseJsonBody } from '../lib/http.mjs';
import { evaluateSuddenStop, HAZARD_TTL_SECONDS, VEHICLE_TTL_SECONDS } from '../lib/pileup.mjs';
import { getItem, putItem } from '../lib/store.mjs';

const VEHICLES_TABLE = process.env.VEHICLES_TABLE || 'fogguard-vehicles';
const HAZARDS_TABLE = process.env.HAZARDS_TABLE || 'fogguard-hazards';

/**
 * POST /telemetry
 * Body: { corridorId, convoyCode?, vehicleId, label?, progressKm, speedKmh, visibilityMeters? }
 */
export async function handler(event) {
  const body = parseJsonBody(event);
  if (!body || !body.vehicleId) {
    return jsonResponse(400, { error: 'vehicleId is required in JSON body.' });
  }

  const corridor = getCorridor(body.corridorId);
  const partitionKey = body.convoyCode
    ? `${corridor.id}#${String(body.convoyCode).toUpperCase()}`
    : corridor.id;

  const nowSec = Math.floor(Date.now() / 1000);
  const pos = interpolateCorridorPosition(corridor, body.progressKm);
  const previous = await getItem(VEHICLES_TABLE, partitionKey, 'vehicleId', body.vehicleId, nowSec);

  const currentPing = {
    corridorId: partitionKey,
    baseCorridorId: corridor.id,
    vehicleId: String(body.vehicleId),
    label: body.label || String(body.vehicleId),
    progressKm: pos.km,
    lat: Number.isFinite(Number(body.lat)) ? Number(body.lat) : pos.lat,
    lng: Number.isFinite(Number(body.lng)) ? Number(body.lng) : pos.lng,
    speedKmh: Math.max(0, Number(body.speedKmh) || 0),
    visibilityMeters: Number.isFinite(Number(body.visibilityMeters))
      ? Number(body.visibilityMeters)
      : 65,
    updatedAt: new Date(nowSec * 1000).toISOString(),
    ttl: nowSec + VEHICLE_TTL_SECONDS,
  };

  await putItem(VEHICLES_TABLE, partitionKey, 'vehicleId', currentPing.vehicleId, currentPing, nowSec);

  const detectedHazard = evaluateSuddenStop(previous, currentPing);
  let createdHazard = null;
  if (detectedHazard) {
    // Deterministic per-minute bucket prevents duplicate alerts for the same stop event
    const bucket = Math.floor(nowSec / 45);
    const hazardId = `AUTO-${currentPing.vehicleId}-${bucket}`;
    createdHazard = await putItem(
      HAZARDS_TABLE,
      partitionKey,
      'hazardId',
      hazardId,
      {
        ...detectedHazard,
        hazardId,
        createdAt: new Date(nowSec * 1000).toISOString(),
        ttl: nowSec + HAZARD_TTL_SECONDS,
      },
      nowSec
    );
  }

  return jsonResponse(200, {
    vehicle: currentPing,
    autoHazardTriggered: Boolean(createdHazard),
    hazard: createdHazard,
  });
}
