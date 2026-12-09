/**
 * Location and Time Analysis Agent
 * Purely deterministic geospatial (Haversine) and temporal scoring.
 * Never uses LLMs for distance or time calculations.
 */

const DEFAULT_LOCATION_THRESHOLDS = [
  { maxMeters: 100, score: 100, status: 'exact_or_very_close' },
  { maxMeters: 500, score: 90, status: 'nearby' },
  { maxMeters: 1000, score: 80, status: 'within_1_km' },
  { maxMeters: 3000, score: 65, status: 'within_3_km' },
  { maxMeters: 5000, score: 45, status: 'within_5_km' },
  { maxMeters: 10000, score: 25, status: 'within_10_km' },
];

const DEFAULT_TIME_THRESHOLDS = [
  { maxHours: 6, score: 100, status: 'within_6_hours' },
  { maxHours: 24, score: 90, status: 'within_24_hours' },
  { maxHours: 72, score: 75, status: 'within_3_days' },
  { maxHours: 168, score: 50, status: 'within_7_days' },
  { maxHours: 336, score: 25, status: 'within_14_days' },
];

const ADDRESS_STOPWORDS = new Set([
  'the', 'near', 'at', 'by', 'in', 'on', 'outside', 'inside', 'area',
  'street', 'st', 'road', 'rd', 'avenue', 'ave', 'building', 'floor',
  'campus', 'city', 'block', 'entrance', 'exit',
]);

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

function parseCoordValue(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'boolean') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function isValidLatLng(lat, lng) {
  return (
    lat !== null &&
    lng !== null &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Calculate geographic distance in metres using the Haversine formula.
 * Returns null if coordinates are missing or invalid.
 */
function calculateHaversineMeters(lat1Raw, lng1Raw, lat2Raw, lng2Raw) {
  const lat1 = parseCoordValue(lat1Raw);
  const lng1 = parseCoordValue(lng1Raw);
  const lat2 = parseCoordValue(lat2Raw);
  const lng2 = parseCoordValue(lng2Raw);

  if (!isValidLatLng(lat1, lng1) || !isValidLatLng(lat2, lng2)) {
    return null;
  }

  const EARTH_RADIUS_METERS = 6371000;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

function calculateHaversineKm(lat1, lng1, lat2, lng2) {
  const meters = calculateHaversineMeters(lat1, lng1, lat2, lng2);
  return meters === null ? null : Math.round((meters / 1000) * 100) / 100;
}

function tokenizeAddress(address) {
  return String(address || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !ADDRESS_STOPWORDS.has(w));
}

function formatDistanceText(meters) {
  if (meters < 1000) return `${meters} metres`;
  return `${Math.round((meters / 1000) * 100) / 100} km`;
}

function scoreLocation(lostLoc, foundLoc, thresholds = DEFAULT_LOCATION_THRESHOLDS) {
  const distanceMeters = calculateHaversineMeters(
    lostLoc?.lat,
    lostLoc?.lng,
    foundLoc?.lat,
    foundLoc?.lng
  );

  if (distanceMeters !== null) {
    const distanceKm = Math.round((distanceMeters / 1000) * 100) / 100;
    let locationScore = 0;
    let locationStatus = 'over_10_km';

    for (const tier of thresholds) {
      if (distanceMeters <= tier.maxMeters) {
        locationScore = tier.score;
        locationStatus = tier.status;
        break;
      }
    }

    return {
      distanceMeters,
      distanceKm,
      locationScore,
      locationStatus,
      reason: `The reported locations are approximately ${formatDistanceText(distanceMeters)} apart.`,
    };
  }

  // Coordinates missing/invalid: check location names cautiously without assuming identical
  const tokensA = tokenizeAddress(lostLoc?.address);
  const tokensB = tokenizeAddress(foundLoc?.address);

  if (tokensA.length > 0 && tokensB.length > 0) {
    const setA = new Set(tokensA);
    const setB = new Set(tokensB);
    let overlap = 0;
    for (const t of setA) if (setB.has(t)) overlap += 1;
    const union = new Set([...setA, ...setB]).size;
    const jaccard = union > 0 ? overlap / union : 0;

    if (jaccard > 0) {
      // Never award 100 from name similarity alone without verified coordinates
      const conservativeScore = Math.min(55, Math.round(jaccard * 55));
      return {
        distanceMeters: null,
        distanceKm: null,
        locationScore: conservativeScore,
        locationStatus: 'name_similarity_only',
        reason: `Coordinates unavailable; location names share partial terms (${conservativeScore}/100 name-only score, not assumed identical).`,
      };
    }

    return {
      distanceMeters: null,
      distanceKm: null,
      locationScore: 0,
      locationStatus: 'different_named_locations',
      reason: 'Coordinates unavailable and location names do not share matching landmarks.',
    };
  }

  return {
    distanceMeters: null,
    distanceKm: null,
    locationScore: null,
    locationStatus: 'unknown',
    reason: 'Location coordinates are missing or invalid; location similarity is unknown.',
  };
}

function parseTimestamp(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const ms = Date.parse(String(raw));
  return Number.isFinite(ms) ? ms : null;
}

function scoreTime(lostDateRaw, foundDateRaw, thresholds = DEFAULT_TIME_THRESHOLDS) {
  const lostMs = parseTimestamp(lostDateRaw);
  const foundMs = parseTimestamp(foundDateRaw);

  if (lostMs === null || foundMs === null) {
    return {
      timeDifferenceHours: null,
      timeScore: null,
      timeStatus: 'unknown',
      reason: 'Timestamp missing or invalid for one or both reports; time similarity is unknown.',
    };
  }

  const signedDiffHours = (foundMs - lostMs) / (1000 * 60 * 60);
  const timeDifferenceHours = Math.round(Math.abs(signedDiffHours) * 100) / 100;

  // If found strictly more than 24h BEFORE lost, flag timeline inconsistency
  if (signedDiffHours < -24) {
    return {
      timeDifferenceHours,
      timeScore: 15,
      timeStatus: 'found_before_lost',
      reason: `Found timestamp precedes lost timestamp by ${timeDifferenceHours} hours (unlikely timeline).`,
    };
  }

  let timeScore = 0;
  let timeStatus = 'over_14_days';
  for (const tier of thresholds) {
    if (timeDifferenceHours <= tier.maxHours) {
      timeScore = tier.score;
      timeStatus = tier.status;
      break;
    }
  }

  return {
    timeDifferenceHours,
    timeScore,
    timeStatus,
    reason:
      timeDifferenceHours === 0
        ? 'The reports share the exact same timestamp.'
        : `The reports were submitted approximately ${timeDifferenceHours} hours apart.`,
  };
}

/**
 * Deterministic Location & Time Analysis Agent
 * Returns normalized 0..100 scores (or null when missing) plus transparent reasons.
 */
function analyzeLocationAndTime(lostItem, foundItem, options = {}) {
  const locResult = scoreLocation(
    lostItem?.location,
    foundItem?.location,
    options.locationThresholds || DEFAULT_LOCATION_THRESHOLDS
  );
  const timeResult = scoreTime(
    lostItem?.dateTime,
    foundItem?.dateTime,
    options.timeThresholds || DEFAULT_TIME_THRESHOLDS
  );

  return {
    distanceMeters: locResult.distanceMeters,
    distanceKm: locResult.distanceKm,
    timeDifferenceHours: timeResult.timeDifferenceHours,
    locationScore: locResult.locationScore,
    timeScore: timeResult.timeScore,
    locationStatus: locResult.locationStatus,
    timeStatus: timeResult.timeStatus,
    reasons: [locResult.reason, timeResult.reason],
  };
}

module.exports = {
  DEFAULT_LOCATION_THRESHOLDS,
  DEFAULT_TIME_THRESHOLDS,
  calculateHaversineMeters,
  calculateHaversineKm,
  scoreLocation,
  scoreTime,
  analyzeLocationAndTime,
};
