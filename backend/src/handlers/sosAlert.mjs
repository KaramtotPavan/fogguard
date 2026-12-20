import { getCorridor, interpolateCorridorPosition } from '../lib/corridors.mjs';
import { jsonResponse, parseJsonBody } from '../lib/http.mjs';
import { HAZARD_TTL_SECONDS } from '../lib/pileup.mjs';
import { putItem } from '../lib/store.mjs';

const HAZARDS_TABLE = process.env.HAZARDS_TABLE || 'fogguard-hazards';

async function publishToSns(subject, message) {
  const topicArn = process.env.SOS_TOPIC_ARN;
  if (!topicArn || process.env.STORAGE_MODE !== 'dynamodb') {
    return {
      mode: 'local-simulated-sns',
      topicArn: topicArn || 'local:fogguard-sos-alerts',
      dispatchedAt: new Date().toISOString(),
      subject,
      message,
    };
  }
  const { SNSClient, PublishCommand } = await import('@aws-sdk/client-sns');
  const sns = new SNSClient({});
  const result = await sns.send(
    new PublishCommand({
      TopicArn: topicArn,
      Subject: subject,
      Message: message,
    })
  );
  return {
    mode: 'aws-sns',
    messageId: result.MessageId,
    topicArn,
    dispatchedAt: new Date().toISOString(),
  };
}

/**
 * POST /sos
 * Body: { corridorId, convoyCode?, vehicleId?, driverName?, contactPhone?, progressKm, visibilityMeters? }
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
  const nearestStop = corridor.safeStops.reduce((best, stop) =>
    Math.abs(stop.km - pos.km) < Math.abs(best.km - pos.km) ? stop : best
  );

  const smsBody = [
    `FOGGUARD SOS ALERT`,
    `Corridor: ${corridor.name}`,
    `Driver/Vehicle: ${body.driverName || body.vehicleId || 'Unknown'}`,
    `Location: KM ${pos.km} (${pos.lat}, ${pos.lng})`,
    `Visibility: ${body.visibilityMeters ?? 40}m`,
    `Nearest Safe Bay: ${nearestStop.name} (KM ${nearestStop.km})`,
    body.contactPhone ? `Emergency Contact: ${body.contactPhone}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const snsReceipt = await publishToSns('FogGuard Winter Emergency SOS', smsBody);

  const hazardId = `SOS-${Date.now()}`;
  const hazard = await putItem(
    HAZARDS_TABLE,
    partitionKey,
    'hazardId',
    hazardId,
    {
      hazardId,
      type: 'SOS_EMERGENCY',
      severity: 'critical',
      autoDetected: false,
      sourceVehicleId: body.vehicleId || 'SOS-UNIT',
      sourceLabel: body.driverName || body.vehicleId || 'SOS Vehicle',
      progressKm: pos.km,
      lat: pos.lat,
      lng: pos.lng,
      visibilityMeters: Number(body.visibilityMeters) || 40,
      message: `Emergency SOS activated near KM ${pos.km}. Keep clear.`,
      createdAt: new Date(nowSec * 1000).toISOString(),
      ttl: nowSec + HAZARD_TTL_SECONDS,
    },
    nowSec
  );

  return jsonResponse(201, { snsReceipt, hazard, nearestSafeStop: nearestStop });
}
