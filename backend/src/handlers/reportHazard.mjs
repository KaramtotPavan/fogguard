import { getCorridor, interpolateCorridorPosition } from '../lib/corridors.mjs';
import { jsonResponse, parseJsonBody } from '../lib/http.mjs';
import { HAZARD_TTL_SECONDS } from '../lib/pileup.mjs';
import { putItem } from '../lib/store.mjs';

const HAZARDS_TABLE = process.env.HAZARDS_TABLE || 'fogguard-hazards';

const HAZARD_DESCRIPTIONS = {
  STALLED_VEHICLE: 'Stalled vehicle reported on carriageway.',
  DENSE_FOG_PATCH: 'Zero-visibility dense fog pocket reported ahead.',
  ACCIDENT: 'Collision / lane blockage reported ahead.',
};

/**
 * POST /report
 * Body: { corridorId, convoyCode?, vehicleId?, progressKm, type, visibilityMeters? }
 */
export async function handler(event) {
  const body = parseJsonBody(event);
  if (!body) {
    return jsonResponse(400, { error: 'Invalid JSON payload.' });
  }

  const corridor = getCorridor(body.corridorId);
  const partitionKey = body.convoyCode
    ? `${corridor.id}#${String(body.convoyCode).toUpperCase()}`
    : corridor.id;

  const nowSec = Math.floor(Date.now() / 1000);
  const pos = interpolateCorridorPosition(corridor, body.progressKm ?? 50);
  const type = HAZARD_DESCRIPTIONS[body.type] ? body.type : 'DENSE_FOG_PATCH';
  const hazardId = `MAN-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const hazard = await putItem(
    HAZARDS_TABLE,
    partitionKey,
    'hazardId',
    hazardId,
    {
      hazardId,
      type,
      severity: type === 'DENSE_FOG_PATCH' ? 'warning' : 'critical',
      autoDetected: false,
      sourceVehicleId: body.vehicleId || 'DRIVER',
      sourceLabel: body.label || body.vehicleId || 'Driver Report',
      progressKm: pos.km,
      lat: pos.lat,
      lng: pos.lng,
      visibilityMeters: Number(body.visibilityMeters) || 50,
      message: body.message || HAZARD_DESCRIPTIONS[type],
      createdAt: new Date(nowSec * 1000).toISOString(),
      ttl: nowSec + HAZARD_TTL_SECONDS,
    },
    nowSec
  );

  return jsonResponse(201, { hazard });
}
