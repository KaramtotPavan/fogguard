import { getCorridor } from '../lib/corridors.mjs';
import { jsonResponse, parseJsonBody } from '../lib/http.mjs';
import { clearCorridorPartition } from '../lib/store.mjs';

const VEHICLES_TABLE = process.env.VEHICLES_TABLE || 'fogguard-vehicles';
const HAZARDS_TABLE = process.env.HAZARDS_TABLE || 'fogguard-hazards';

/**
 * POST /reset
 * Clears active demo vehicles & hazards for a corridor/convoy partition.
 */
export async function handler(event) {
  const body = parseJsonBody(event) || {};
  const corridor = getCorridor(body.corridorId);
  const partitionKey = body.convoyCode
    ? `${corridor.id}#${String(body.convoyCode).toUpperCase()}`
    : corridor.id;

  const [clearedVehicles, clearedHazards] = await Promise.all([
    clearCorridorPartition(VEHICLES_TABLE, partitionKey),
    clearCorridorPartition(HAZARDS_TABLE, partitionKey),
  ]);

  return jsonResponse(200, {
    partitionKey,
    clearedVehicles,
    clearedHazards,
  });
}
