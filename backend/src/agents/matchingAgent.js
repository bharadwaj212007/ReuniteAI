const { analyzeLocationAndTime } = require('./locationTimeAgent');
const {
  tokenize,
  buildFallbackDescriptionAnalysis,
  calculateDescriptionSimilarity,
} = require('./descriptionAgent');

/**
 * Configurable matching weights (must sum to 100).
 * Scores are heuristic matching signals, NOT calibrated probabilities or proof of ownership.
 */
const DEFAULT_WEIGHTS = {
  image: 35,
  description: 30,
  location: 20,
  time: 15,
};

function jaccardSimilarity(arrA = [], arrB = []) {
  const setA = new Set(arrA.map((s) => String(s).toLowerCase().trim()).filter(Boolean));
  const setB = new Set(arrB.map((s) => String(s).toLowerCase().trim()).filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

function getTier(score) {
  if (score >= 85) return 'Strong potential match';
  if (score >= 70) return 'Possible match';
  if (score >= 50) return 'Weak match';
  return 'Do not recommend';
}

function scoreImageSimilarity(lostItem, foundItem, maxScore = DEFAULT_WEIGHTS.image) {
  const imgA = lostItem.aiImageAnalysis || {};
  const imgB = foundItem.aiImageAnalysis || {};

  // Missing image or missing image analysis cannot be treated as a match
  const hasImageA = Boolean(lostItem.imageUrl) && imgA.hasImage !== false;
  const hasImageB = Boolean(foundItem.imageUrl) && imgB.hasImage !== false;
  const hasInfoA =
    hasImageA &&
    (Boolean(imgA.category && imgA.category !== 'Unknown') || (imgA.colors || []).length > 0);
  const hasInfoB =
    hasImageB &&
    (Boolean(imgB.category && imgB.category !== 'Unknown') || (imgB.colors || []).length > 0);

  if (!hasInfoA || !hasInfoB) {
    return {
      score: 0,
      reason: 'Insufficient visual analysis data on one or both items (missing images/fields are not rewarded).',
    };
  }

  let points = 0;
  const reasons = [];

  // Category match from visual analysis only (up to 10/35)
  const catA = (imgA.category || '').toLowerCase();
  const catB = (imgB.category || '').toLowerCase();
  if (catA && catB && catA !== 'unknown' && catA === catB) {
    points += 10;
    reasons.push(`Matching visual category (${imgA.category})`);
  }

  // Item type match (up to 9/35)
  const typeA = (imgA.itemType || '').toLowerCase();
  const typeB = (imgB.itemType || '').toLowerCase();
  if (typeA && typeB && typeA !== 'unknown' && (typeA === typeB || typeA.includes(typeB) || typeB.includes(typeA))) {
    points += 9;
    reasons.push(`Same detected object type (${imgA.itemType})`);
  }

  // Colors match from visual analysis only (up to 7/35)
  const colorsA = Array.isArray(imgA.colors) ? imgA.colors : [];
  const colorsB = Array.isArray(imgB.colors) ? imgB.colors : [];
  const colorOverlap = jaccardSimilarity(colorsA, colorsB);
  if (colorOverlap > 0) {
    points += Math.round(7 * Math.min(1, colorOverlap * 1.4));
    reasons.push(`Matching visual color profile (${colorsA.join(', ')})`);
  }

  // Brand match from visual analysis only (up to 5/35)
  const brandA = (imgA.brand || 'Unknown').toLowerCase();
  const brandB = (imgB.brand || 'Unknown').toLowerCase();
  if (brandA !== 'unknown' && brandB !== 'unknown' && brandA === brandB) {
    points += 5;
    reasons.push(`Matching visible brand (${imgA.brand})`);
  }

  // Distinctive visual features & visible damage overlap (up to 4/35)
  // Note: Compares extracted visual attributes rather than pixel-level embeddings.
  const featTokensA = tokenize(
    (imgA.distinctiveFeatures || []).join(' ') +
      ' ' +
      (imgA.visibleDamage || []).join(' ') +
      ' ' +
      (imgA.visualDescription || '')
  );
  const featTokensB = tokenize(
    (imgB.distinctiveFeatures || []).join(' ') +
      ' ' +
      (imgB.visibleDamage || []).join(' ') +
      ' ' +
      (imgB.visualDescription || '')
  );
  const featOverlap = jaccardSimilarity(featTokensA, featTokensB);
  if (featOverlap > 0) {
    points += Math.round(4 * Math.min(1, featOverlap * 2));
    reasons.push('Overlapping extracted visual details / damage cues');
  }

  const normalizedScore = Math.min(maxScore, Math.round((points / 35) * maxScore));
  return {
    score: normalizedScore,
    reason:
      reasons.length > 0
        ? `Extracted visual attribute comparison: ${reasons.join('; ')}.`
        : 'Low extracted visual attribute overlap.',
  };
}

function scoreDescriptionSimilarity(lostItem, foundItem, maxScore = DEFAULT_WEIGHTS.description) {
  const descA =
    lostItem.aiDescriptionAnalysis ||
    buildFallbackDescriptionAnalysis({
      title: lostItem.title,
      description: lostItem.description,
      category: lostItem.category,
      color: lostItem.color,
      brand: lostItem.brand,
      distinctiveFeatures: lostItem.distinctiveFeatures,
    });

  const descB =
    foundItem.aiDescriptionAnalysis ||
    buildFallbackDescriptionAnalysis({
      title: foundItem.title,
      description: foundItem.description,
      category: foundItem.category,
      color: foundItem.color,
      brand: foundItem.brand,
      distinctiveFeatures: foundItem.distinctiveFeatures,
    });

  const sim = calculateDescriptionSimilarity(descA, descB);
  const score = Math.min(maxScore, Math.round(sim.scoreRatio * maxScore));

  return {
    score,
    reason: sim.reasons.join('; ') + '.',
  };
}

/**
 * Evaluate a single lost & found pair.
 */
function evaluatePair(lostItem, foundItem, weights = DEFAULT_WEIGHTS) {
  const imageResult = scoreImageSimilarity(lostItem, foundItem, weights.image);
  const descResult = scoreDescriptionSimilarity(lostItem, foundItem, weights.description);
  const locTimeResult = analyzeLocationAndTime(lostItem, foundItem);

  const weightedLocationScore =
    locTimeResult.locationScore !== null
      ? Math.round((locTimeResult.locationScore / 100) * weights.location)
      : 0;
  const weightedTimeScore =
    locTimeResult.timeScore !== null
      ? Math.round((locTimeResult.timeScore / 100) * weights.time)
      : 0;

  const totalScore = Math.min(
    100,
    imageResult.score +
      descResult.score +
      weightedLocationScore +
      weightedTimeScore
  );

  const tier = getTier(totalScore);

  return {
    lostItemId: lostItem.id,
    foundItemId: foundItem.id,
    lostUserId: lostItem.userId,
    foundUserId: foundItem.userId,
    totalScore,
    tier,
    breakdown: {
      imageScore: imageResult.score,
      descriptionScore: descResult.score,
      locationScore: weightedLocationScore,
      timeScore: weightedTimeScore,
    },
    explanation: [
      imageResult.reason,
      descResult.reason,
      ...(locTimeResult.reasons || []),
    ],
    distanceMeters: locTimeResult.distanceMeters,
    distanceKm: locTimeResult.distanceKm,
    timeDiffHours: locTimeResult.timeDifferenceHours,
    locationSimilarity100: locTimeResult.locationScore,
    timeSimilarity100: locTimeResult.timeScore,
    locationStatus: locTimeResult.locationStatus,
    timeStatus: locTimeResult.timeStatus,
  };
}

/**
 * Compare a newly reported item against candidate opposite-type items.
 * Only returns matches scoring >= 50.
 */
function findPotentialMatches(targetItem, candidateItems, weights = DEFAULT_WEIGHTS) {
  const isLostTarget = targetItem.type === 'lost';
  const results = [];

  for (const candidate of candidateItems) {
    if (candidate.status === 'recovered' || candidate.status === 'closed' || candidate.status === 'flagged') {
      continue;
    }
    // Avoid matching a user's own item to their own opposite report unless demo testing? Actually allow or skip?
    // Allowing different users primarily, and even same-user in single-user hackathon demo is helpful!
    const lost = isLostTarget ? targetItem : candidate;
    const found = isLostTarget ? candidate : targetItem;

    const evaluated = evaluatePair(lost, found, weights);
    if (evaluated.totalScore >= 50) {
      results.push(evaluated);
    }
  }

  return results.sort((a, b) => b.totalScore - a.totalScore);
}

module.exports = {
  DEFAULT_WEIGHTS,
  evaluatePair,
  findPotentialMatches,
  getTier,
};
