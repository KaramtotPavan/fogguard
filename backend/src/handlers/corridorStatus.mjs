import { getCorridor } from '../lib/corridors.mjs';
import { getQueryParams, jsonResponse } from '../lib/http.mjs';
import { filterHazardsAhead } from '../lib/pileup.mjs';
import { queryByCorridor } from '../lib/store.mjs';

const VEHICLES_TABLE = process.env.VEHICLES_TABLE || 'fogguard-vehicles';
const HAZARDS_TABLE = process.env.HAZARDS_TABLE || 'fogguard-hazards';

/**
 * GET /corridor-status?corridorId=yamuna-expressway&convoyCode=FOG123&progressKm=80&vehicleId=CAR-2
 */
export async function handler(event) {
  const params = getQueryParams(event);
  const corridor = getCorridor(params.corridorId);
  const partitionKey = params.convoyCode
    ? `${corridor.id}#${String(params.convoyCode).toUpperCase()}`
    : corridor.id;

  const nowSec = Math.floor(Date.now() / 1000);
  const [vehicles, hazards] = await Promise.all([
    queryByCorridor(VEHICLES_TABLE, partitionKey, nowSec),
    queryByCorridor(HAZARDS_TABLE, partitionKey, nowSec),
  ]);

  const viewerKm = params.progressKm !== undefined ? Number(params.progressKm) : null;
  const hazardsAhead =
    viewerKm !== null && Number.isFinite(viewerKm)
      ? filterHazardsAhead(hazards, viewerKm, 20, params.vehicleId || null)
      : hazards;

  return jsonResponse(200, {
    corridorId: corridor.id,
    partitionKey,
    vehicles: vehicles.sort((a, b) => a.progressKm - b.progressKm),
    hazards: hazards.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    hazardsAhead,
    polledAt: new Date(nowSec * 1000).toISOString(),
  });
}
