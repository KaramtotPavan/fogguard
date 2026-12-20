import assert from 'node:assert/strict';
import test from 'node:test';

import { handler as corridorStatusHandler } from '../src/handlers/corridorStatus.mjs';
import { handler as reportHazardHandler } from '../src/handlers/reportHazard.mjs';
import { handler as resetCorridorHandler } from '../src/handlers/resetCorridor.mjs';
import { handler as routeVisibilityHandler } from '../src/handlers/routeVisibility.mjs';
import { handler as sosAlertHandler } from '../src/handlers/sosAlert.mjs';
import { handler as telemetryHandler } from '../src/handlers/telemetry.mjs';
import { buildCustomCorridor, classifyVisibility, getCorridor, interpolateCorridorPosition } from '../src/lib/corridors.mjs';
import { clearMemoryStore, putItem, queryByCorridor } from '../src/lib/store.mjs';

test('classifyVisibility scores dense fog, moderate fog, and clear', () => {
  assert.equal(classifyVisibility(40).level, 'DENSE_FOG');
  assert.equal(classifyVisibility(40).maxSafeSpeedKmh, 35);
  assert.equal(classifyVisibility(150).level, 'MODERATE_FOG');
  assert.equal(classifyVisibility(600).level, 'CLEAR');
});

test('interpolateCorridorPosition interpolates along corridor checkpoints', () => {
  const corridor = getCorridor('yamuna-expressway');
  const pos = interpolateCorridorPosition(corridor, 21);
  assert.equal(pos.km, 21);
  assert.ok(pos.lat < corridor.checkpoints[0].lat && pos.lat > corridor.checkpoints[1].lat);
});

test('routeVisibility returns dense fog simulation and departure advice', async () => {
  const res = await routeVisibilityHandler({
    queryStringParameters: { corridorId: 'yamuna-expressway', simulateFog: 'true' },
  });
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.source, 'simulated-dense-fog');
  assert.equal(body.overallRisk.level, 'DENSE_FOG');
  assert.equal(body.checkpoints.length, 5);
  assert.ok(body.departureAdvice.recommendedLabel);
});

test('telemetry auto-detects sudden stop in dense fog and alerts trailing car', async () => {
  clearMemoryStore();

  // Lead car cruising at 75 km/h at KM 80
  const ping1 = await telemetryHandler({
    body: JSON.stringify({
      corridorId: 'yamuna-expressway',
      convoyCode: 'WINTER1',
      vehicleId: 'CAR-LEAD',
      label: 'Lead Car',
      progressKm: 80,
      speedKmh: 75,
      visibilityMeters: 45,
    }),
  });
  assert.equal(JSON.parse(ping1.body).autoHazardTriggered, false);

  // Lead car brakes abruptly to 4 km/h at KM 80.5
  const ping2 = await telemetryHandler({
    body: JSON.stringify({
      corridorId: 'yamuna-expressway',
      convoyCode: 'WINTER1',
      vehicleId: 'CAR-LEAD',
      label: 'Lead Car',
      progressKm: 80.5,
      speedKmh: 4,
      visibilityMeters: 45,
    }),
  });
  const ping2Body = JSON.parse(ping2.body);
  assert.equal(ping2Body.autoHazardTriggered, true);
  assert.equal(ping2Body.hazard.type, 'SUDDEN_STOP');
  assert.equal(ping2Body.hazard.severity, 'critical');

  // Trailing car 1.2 km behind receives the warning ahead
  const trailStatusRes = await corridorStatusHandler({
    queryStringParameters: {
      corridorId: 'yamuna-expressway',
      convoyCode: 'WINTER1',
      progressKm: '79.3',
      vehicleId: 'CAR-TRAIL',
    },
  });
  const trailStatus = JSON.parse(trailStatusRes.body);
  assert.equal(trailStatus.hazardsAhead.length, 1);
  assert.equal(trailStatus.hazardsAhead[0].distanceAheadKm, 1.2);

  // Lead car does NOT alert on its own hazard
  const leadStatusRes = await corridorStatusHandler({
    queryStringParameters: {
      corridorId: 'yamuna-expressway',
      convoyCode: 'WINTER1',
      progressKm: '80.5',
      vehicleId: 'CAR-LEAD',
    },
  });
  assert.equal(JSON.parse(leadStatusRes.body).hazardsAhead.length, 0);
});

test('manual report and SOS alert publish hazard and nearest safe stop', async () => {
  clearMemoryStore();

  const reportRes = await reportHazardHandler({
    body: JSON.stringify({
      corridorId: 'nh44-ambala',
      vehicleId: 'CAR-1',
      progressKm: 52,
      type: 'STALLED_VEHICLE',
      visibilityMeters: 50,
    }),
  });
  assert.equal(reportRes.statusCode, 201);
  assert.equal(JSON.parse(reportRes.body).hazard.type, 'STALLED_VEHICLE');

  const sosRes = await sosAlertHandler({
    body: JSON.stringify({
      corridorId: 'nh44-ambala',
      vehicleId: 'CAR-1',
      driverName: 'Karamtot Pavan',
      contactPhone: '+919999999999',
      progressKm: 54,
      visibilityMeters: 35,
    }),
  });
  assert.equal(sosRes.statusCode, 201);
  const sosBody = JSON.parse(sosRes.body);
  assert.equal(sosBody.snsReceipt.mode, 'local-simulated-sns');
  assert.equal(sosBody.nearestSafeStop.name, 'Panipat Toll Safe Bay');
});

test('memory store enforces DynamoDB-style TTL expiration', async () => {
  clearMemoryStore();
  await putItem('test-table', 'corridor-1', 'hazardId', 'H1', { ttl: 1000, msg: 'old' }, 900);
  await putItem('test-table', 'corridor-1', 'hazardId', 'H2', { ttl: 2000, msg: 'active' }, 900);

  const activeAt1500 = await queryByCorridor('test-table', 'corridor-1', 1500);
  assert.equal(activeAt1500.length, 1);
  assert.equal(activeAt1500[0].hazardId, 'H2');
});

test('buildCustomCorridor creates 5 checkpoints and resetCorridor clears state', async () => {
  const custom = buildCustomCorridor(
    { name: 'Delhi', lat: 28.6139, lng: 77.209 },
    { name: 'Jaipur', lat: 26.9124, lng: 75.7873 }
  );
  assert.equal(custom.checkpoints.length, 5);
  assert.ok(custom.distanceKm > 200);

  clearMemoryStore();
  await reportHazardHandler({
    body: JSON.stringify({
      corridorId: 'yamuna-expressway',
      convoyCode: 'DEMO1',
      progressKm: 40,
      type: 'DENSE_FOG_PATCH',
    }),
  });
  const resetRes = await resetCorridorHandler({
    body: JSON.stringify({ corridorId: 'yamuna-expressway', convoyCode: 'DEMO1' }),
  });
  assert.equal(resetRes.statusCode, 200);
  assert.equal(JSON.parse(resetRes.body).clearedHazards, 1);
});
