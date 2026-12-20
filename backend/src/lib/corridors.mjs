/**
 * Predefined fog-prone Indian winter highway corridors, safe pull-over stops,
 * and geospatial/visibility scoring utilities.
 */

export const CORRIDORS = {
  'yamuna-expressway': {
    id: 'yamuna-expressway',
    name: 'Delhi → Agra (Yamuna Expressway)',
    distanceKm: 165,
    checkpoints: [
      { km: 0, label: 'Greater Noida Zero Point', lat: 28.4595, lng: 77.5218 },
      { km: 42, label: 'Jewar Toll Plaza', lat: 28.1268, lng: 77.5582 },
      { km: 85, label: 'Mathura Bajna Stretch', lat: 27.8492, lng: 77.6691 },
      { km: 128, label: 'Vrindavan / Mant Cut', lat: 27.5712, lng: 77.7211 },
      { km: 165, label: 'Agra Ring Road Exit', lat: 27.2046, lng: 78.0342 },
    ],
    safeStops: [
      { km: 42, name: 'Jewar Toll Plaza Lay-by', type: 'Toll & Patrol', lat: 28.1268, lng: 77.5582 },
      { km: 85, name: 'Mile-85 Highway Food Plaza', type: 'Rest Area', lat: 27.8492, lng: 77.6691 },
      { km: 128, name: 'Mathura Trauma & Fuel Stop', type: 'Emergency & Fuel', lat: 27.5712, lng: 77.7211 },
    ],
  },
  'nh44-ambala': {
    id: 'nh44-ambala',
    name: 'Delhi → Ambala (NH-44 GT Road)',
    distanceKm: 200,
    checkpoints: [
      { km: 0, label: 'Singhu Border', lat: 28.8473, lng: 77.1255 },
      { km: 55, label: 'Panipat Elevated Corridor', lat: 29.3909, lng: 76.9635 },
      { km: 115, label: 'Karnal Lake Stretch', lat: 29.6857, lng: 76.9905 },
      { km: 158, label: 'Kurukshetra Pipli', lat: 29.9695, lng: 76.8783 },
      { km: 200, label: 'Ambala Cantt Junction', lat: 30.3358, lng: 76.8439 },
    ],
    safeStops: [
      { km: 55, name: 'Panipat Toll Safe Bay', type: 'Toll & Patrol', lat: 29.3909, lng: 76.9635 },
      { km: 115, name: 'Karnal Oasis Highway Hub', type: 'Rest Area', lat: 29.6857, lng: 76.9905 },
      { km: 158, name: 'Pipli Highway Aid Post', type: 'Emergency & Fuel', lat: 29.9695, lng: 76.8783 },
    ],
  },
  'nh27-lucknow': {
    id: 'nh27-lucknow',
    name: 'Lucknow → Kanpur (NH-27)',
    distanceKm: 85,
    checkpoints: [
      { km: 0, label: 'Shaheed Path Lucknow', lat: 26.7844, lng: 80.8927 },
      { km: 25, label: 'Banthra Open Plains', lat: 26.7011, lng: 80.8184 },
      { km: 48, label: 'Nawabganj Bird Sanctuary Stretch', lat: 26.6151, lng: 80.6542 },
      { km: 68, label: 'Unnao Bypass', lat: 26.5464, lng: 80.4879 },
      { km: 85, label: 'Kanpur Ganga Bridge Approach', lat: 26.4699, lng: 80.3519 },
    ],
    safeStops: [
      { km: 25, name: 'Nawabganj Toll Plaza', type: 'Toll & Patrol', lat: 26.7011, lng: 80.8184 },
      { km: 68, name: 'Unnao Highway Rest Stop', type: 'Rest Area', lat: 26.5464, lng: 80.4879 },
    ],
  },
};

export function getCorridor(corridorId) {
  return CORRIDORS[corridorId] || CORRIDORS['yamuna-expressway'];
}

export function listCorridors() {
  return Object.values(CORRIDORS).map(({ id, name, distanceKm }) => ({
    id,
    name,
    distanceKm,
  }));
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Builds a dynamic 5-checkpoint corridor between any two geocoded points.
 */
export function buildCustomCorridor(origin, destination) {
  const straightKm = Math.max(15, Math.round(haversineKm(origin.lat, origin.lng, destination.lat, destination.lng) * 1.18));
  const slug = `${origin.name}-${destination.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const fractions = [0, 0.25, 0.5, 0.75, 1];
  const checkpoints = fractions.map((f, idx) => ({
    km: Math.round(straightKm * f),
    label:
      idx === 0
        ? origin.name
        : idx === 4
        ? destination.name
        : `Mid-Route Stretch ${idx}`,
    lat: Number((origin.lat + (destination.lat - origin.lat) * f).toFixed(4)),
    lng: Number((origin.lng + (destination.lng - origin.lng) * f).toFixed(4)),
  }));

  const safeStops = [
    { km: checkpoints[1].km, name: `${origin.name} Highway Bay`, type: 'Rest Area', lat: checkpoints[1].lat, lng: checkpoints[1].lng },
    { km: checkpoints[3].km, name: `${destination.name} Toll Plaza`, type: 'Toll & Patrol', lat: checkpoints[3].lat, lng: checkpoints[3].lng },
  ];

  return {
    id: `custom-${slug}`,
    name: `${origin.name} → ${destination.name} (Custom Route)`,
    distanceKm: straightKm,
    checkpoints,
    safeStops,
  };
}

/**
 * Interpolates lat/lng along a corridor given progress in kilometers.
 */
export function interpolateCorridorPosition(corridor, progressKm) {
  const clampedKm = Math.max(0, Math.min(corridor.distanceKm, Number(progressKm) || 0));
  const points = corridor.checkpoints;
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i];
    const end = points[i + 1];
    if (clampedKm >= start.km && clampedKm <= end.km) {
      const span = end.km - start.km || 1;
      const t = (clampedKm - start.km) / span;
      return {
        km: Number(clampedKm.toFixed(2)),
        lat: Number((start.lat + (end.lat - start.lat) * t).toFixed(5)),
        lng: Number((start.lng + (end.lng - start.lng) * t).toFixed(5)),
      };
    }
  }
  const last = points[points.length - 1];
  return { km: last.km, lat: last.lat, lng: last.lng };
}

/**
 * Classifies visibility in meters into actionable driving risk levels.
 */
export function classifyVisibility(visibilityMeters) {
  const vis = Number(visibilityMeters);
  if (!Number.isFinite(vis) || vis <= 75) {
    return {
      level: 'DENSE_FOG',
      label: 'Dense Fog',
      maxSafeSpeedKmh: 35,
      severity: 'critical',
    };
  }
  if (vis <= 250) {
    return {
      level: 'MODERATE_FOG',
      label: 'Moderate Fog',
      maxSafeSpeedKmh: 55,
      severity: 'warning',
    };
  }
  return {
    level: 'CLEAR',
    label: 'Clear',
    maxSafeSpeedKmh: 90,
    severity: 'safe',
  };
}

export function getFogPrecautions(severity) {
  const base = [
    'Use low-beam headlights and fog lamps only; high beams reflect off fog droplets.',
    'Do NOT drive with hazard blinkers on—trailing drivers may think you are stopped.',
    'Keep a minimum 4-second following gap and track the left-edge road markings.',
  ];
  if (severity === 'critical') {
    return [
      'Visibility under 75m: keep speed under 35 km/h or pull completely off the carriageway at a marked safe bay.',
      ...base,
    ];
  }
  if (severity === 'warning') {
    return [
      'Moderate fog patches ahead: keep speed under 55 km/h and avoid overtaking.',
      ...base,
    ];
  }
  return [
    'Visibility is currently favorable, but watch for sudden fog pockets near bridges and open fields.',
    ...base,
  ];
}
