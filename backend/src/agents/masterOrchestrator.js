const store = require('../services/storeService');
const { analyzeImage } = require('./imageAnalysisAgent');
const {
  analyzeDescription,
  buildFallbackDescriptionAnalysis,
} = require('./descriptionAgent');
const { calculateHaversineMeters } = require('./locationTimeAgent');
const { findPotentialMatches } = require('./matchingAgent');
const { getPublicVerificationQuestions } = require('./ownershipVerificationAgent');
const {
  notifyMatchFound,
  getSocketIo,
} = require('./notificationRecoveryAgent');

function sanitizeErrorText(err) {
  const msg = String(err?.message || 'Unexpected agent error');
  // Redact any accidental API key or Bearer token patterns
  return msg
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .slice(0, 180);
}

function isValidImageAnalysis(obj) {
  return Boolean(
    obj &&
      typeof obj === 'object' &&
      typeof obj.category === 'string' &&
      typeof obj.itemType === 'string' &&
      typeof obj.visualDescription === 'string'
  );
}

function isValidDescriptionAnalysis(obj) {
  return Boolean(
    obj &&
      typeof obj === 'object' &&
      typeof obj.itemType === 'string' &&
      Array.isArray(obj.keywords) &&
      (obj.keywords.length > 0 || obj.itemType !== 'unknown')
  );
}

async function logAgentExecution({
  agentName,
  status,
  mode = 'deterministic',
  taskPerformed,
  executionResult,
  durationMs = 0,
  error = null,
}) {
  try {
    const entry = await store.create('agentLogs', {
      agentName,
      status,
      mode,
      taskPerformed,
      executionResult,
      durationMs,
      error,
    });

    const io = getSocketIo();
    if (io) {
      io.emit('agent:activity', entry);
    }
    return entry;
  } catch (err) {
    console.warn('[masterOrchestrator] Failed to persist agent log:', err.message);
    return null;
  }
}

/**
 * Master Orchestrator Agent
 * Coordinates all 6 ReuniteAI agents in sequence with fault isolation,
 * analysis reuse, duplicate prevention, and structured visibility.
 */
async function processNewItemReport({
  itemData,
  itemType,
  uploadedFile = null,
  agentsOverride = {},
}) {
  const pipelineStart = Date.now();
  const collection = itemType === 'lost' ? 'lostItems' : 'foundItems';
  const oppositeCollection = itemType === 'lost' ? 'foundItems' : 'lostItems';

  const runImageAnalysis = agentsOverride.analyzeImage || analyzeImage;
  const runDescriptionAnalysis = agentsOverride.analyzeDescription || analyzeDescription;
  const runFindPotentialMatches = agentsOverride.findPotentialMatches || findPotentialMatches;
  const runNotifyMatchFound = agentsOverride.notifyMatchFound || notifyMatchFound;

  const { editedImageAnalysis, ...cleanItemData } = itemData;
  const agentSteps = [];

  // 1. Image Analysis Agent (reuse if already analyzed, skip if no image, isolate failures)
  let imageAnalysis = null;
  const imgStart = Date.now();
  if (isValidImageAnalysis(cleanItemData.aiImageAnalysis)) {
    imageAnalysis = cleanItemData.aiImageAnalysis;
    const msg = 'Skipped fresh image analysis; reused existing valid image analysis.';
    agentSteps.push({ agent: 'imageAnalysisAgent', status: 'skipped', reason: msg });
    await logAgentExecution({
      agentName: 'imageAnalysisAgent',
      status: 'skipped',
      mode: imageAnalysis.mode || 'fallback',
      taskPerformed: `Check image analysis for ${itemType} item "${cleanItemData.title}"`,
      executionResult: msg,
      durationMs: Date.now() - imgStart,
    });
  } else if (isValidImageAnalysis(editedImageAnalysis) && uploadedFile?.localPath) {
    imageAnalysis = {
      ...editedImageAnalysis,
      hasImage: true,
    };
    const msg = 'Reused preview image analysis (with user edits) instead of re-analyzing.';
    agentSteps.push({ agent: 'imageAnalysisAgent', status: 'skipped', reason: msg });
    await logAgentExecution({
      agentName: 'imageAnalysisAgent',
      status: 'skipped',
      mode: imageAnalysis.mode || 'fallback',
      taskPerformed: `Reuse preview image analysis for ${itemType} item "${cleanItemData.title}"`,
      executionResult: msg,
      durationMs: Date.now() - imgStart,
    });
  } else if (!uploadedFile?.localPath) {
    imageAnalysis = await runImageAnalysis({
      imagePath: null,
      mimeType: null,
      hints: {},
    });
    const msg = 'Skipped visual inspection because no image was uploaded.';
    agentSteps.push({ agent: 'imageAnalysisAgent', status: 'skipped', reason: msg });
    await logAgentExecution({
      agentName: 'imageAnalysisAgent',
      status: 'skipped',
      mode: 'fallback',
      taskPerformed: `Image check for ${itemType} item "${cleanItemData.title}"`,
      executionResult: msg,
      durationMs: Date.now() - imgStart,
    });
  } else {
    try {
      imageAnalysis = await runImageAnalysis({
        imagePath: uploadedFile.localPath,
        mimeType: uploadedFile.mimeType || null,
        hints: {
          title: cleanItemData.title,
          category: cleanItemData.category,
          color: cleanItemData.color,
          brand: cleanItemData.brand,
          distinctiveFeatures: cleanItemData.distinctiveFeatures,
        },
      });
      const stepStatus = imageAnalysis.mode === 'gemini' ? 'success' : 'fallback';
      const summary = `Extracted ${imageAnalysis.category} / ${imageAnalysis.itemType} (${
        imageAnalysis.analysisMode || imageAnalysis.mode
      } mode).`;
      agentSteps.push({ agent: 'imageAnalysisAgent', status: stepStatus, reason: summary });
      await logAgentExecution({
        agentName: 'imageAnalysisAgent',
        status: stepStatus,
        mode: imageAnalysis.mode,
        taskPerformed: `Analyze uploaded image for ${itemType} item "${cleanItemData.title}"`,
        executionResult: summary,
        durationMs: imageAnalysis.durationMs || Date.now() - imgStart,
        error: imageAnalysis.fallbackReason || null,
      });
    } catch (err) {
      const safeErr = sanitizeErrorText(err);
      imageAnalysis = {
        category: 'Unknown',
        itemType: 'Unknown',
        colors: [],
        brand: 'Unknown',
        distinctiveFeatures: [],
        visibleDamage: [],
        visualDescription: 'Image analysis failed safely; report saved without visual tags.',
        analysisMode: 'demo-fallback',
        mode: 'fallback',
        hasImage: true,
      };
      agentSteps.push({
        agent: 'imageAnalysisAgent',
        status: 'failed',
        reason: `Image analysis failed safely: ${safeErr}`,
      });
      await logAgentExecution({
        agentName: 'imageAnalysisAgent',
        status: 'error',
        mode: 'fallback',
        taskPerformed: `Analyze image for ${itemType} item "${cleanItemData.title}"`,
        executionResult: 'Handled image agent error safely; continued pipeline.',
        durationMs: Date.now() - imgStart,
        error: safeErr,
      });
    }
  }

  // 2. Description Understanding Agent (reuse if already valid, isolate failures)
  let descAnalysis = null;
  const descStart = Date.now();
  if (isValidDescriptionAnalysis(cleanItemData.aiDescriptionAnalysis)) {
    descAnalysis = cleanItemData.aiDescriptionAnalysis;
    const msg = 'Skipped description re-analysis; reused existing structured analysis.';
    agentSteps.push({ agent: 'descriptionAgent', status: 'skipped', reason: msg });
    await logAgentExecution({
      agentName: 'descriptionAgent',
      status: 'skipped',
      mode: descAnalysis.mode || 'fallback',
      taskPerformed: `Reuse description analysis for "${cleanItemData.title}"`,
      executionResult: msg,
      durationMs: Date.now() - descStart,
    });
  } else {
    try {
      descAnalysis = await runDescriptionAnalysis({
        title: cleanItemData.title,
        description: cleanItemData.description,
        category: cleanItemData.category,
        color: cleanItemData.color,
        brand: cleanItemData.brand,
        distinctiveFeatures: cleanItemData.distinctiveFeatures,
      });
      const stepStatus = descAnalysis.mode === 'gemini' ? 'success' : 'fallback';
      const summary = `Extracted type "${descAnalysis.itemType}", ${descAnalysis.keywords.length} keywords, ${descAnalysis.synonyms.length} synonyms (${descAnalysis.analysisMode || descAnalysis.mode} mode).`;
      agentSteps.push({ agent: 'descriptionAgent', status: stepStatus, reason: summary });
      await logAgentExecution({
        agentName: 'descriptionAgent',
        status: stepStatus,
        mode: descAnalysis.mode,
        taskPerformed: `Extract structured attributes for "${cleanItemData.title}"`,
        executionResult: summary,
        durationMs: descAnalysis.durationMs || Date.now() - descStart,
        error: descAnalysis.fallbackReason || null,
      });
    } catch (err) {
      const safeErr = sanitizeErrorText(err);
      descAnalysis = buildFallbackDescriptionAnalysis({
        title: cleanItemData.title,
        description: cleanItemData.description,
        category: cleanItemData.category,
        color: cleanItemData.color,
        brand: cleanItemData.brand,
        distinctiveFeatures: cleanItemData.distinctiveFeatures,
      });
      agentSteps.push({
        agent: 'descriptionAgent',
        status: 'failed',
        reason: `Description agent failed safely (${safeErr}); deterministic fallback applied.`,
      });
      await logAgentExecution({
        agentName: 'descriptionAgent',
        status: 'error',
        mode: 'fallback',
        taskPerformed: `Analyze description for "${cleanItemData.title}"`,
        executionResult: 'Handled description agent error safely using fallback.',
        durationMs: Date.now() - descStart,
        error: safeErr,
      });
    }
  }

  // Persist item report before matching so local JSON store always captures the submission
  const savedItem = await store.create(collection, {
    ...cleanItemData,
    type: itemType,
    aiImageAnalysis: imageAnalysis,
    aiDescriptionAnalysis: descAnalysis,
    status: cleanItemData.status || 'open',
  });

  // 3. Location & Time Agent preparation
  const locStart = Date.now();
  const hasCoords =
    calculateHaversineMeters(
      savedItem.location?.lat,
      savedItem.location?.lng,
      savedItem.location?.lat,
      savedItem.location?.lng
    ) !== null;
  const hasTimestamp = Boolean(savedItem.dateTime && !Number.isNaN(Date.parse(savedItem.dateTime)));
  const locSummary = `Prepared location (coords: ${hasCoords ? 'valid' : 'missing'}) and timestamp (${
    hasTimestamp ? 'valid' : 'missing'
  }) for deterministic comparison.`;
  agentSteps.push({ agent: 'locationTimeAgent', status: 'success', reason: locSummary });

  // 4. Matching Agent (compare against opposite-type reports, isolate failures)
  const matchStart = Date.now();
  let matchingCompleted = false;
  let candidates = [];
  const createdMatches = [];
  let skippedDuplicateMatches = 0;

  try {
    candidates = await store.findWhere(oppositeCollection, {
      status: { $nin: ['recovered', 'closed', 'flagged'] },
    });
    const scoredMatches = runFindPotentialMatches(savedItem, candidates);
    const idField = itemType === 'lost' ? 'lostItemId' : 'foundItemId';
    const existingMatches = await store.findWhere('matches', { [idField]: savedItem.id });

    await logAgentExecution({
      agentName: 'locationTimeAgent',
      status: 'success',
      mode: 'deterministic',
      taskPerformed: `Compute Haversine distances & time windows across ${candidates.length} ${oppositeCollection}`,
      executionResult: locSummary,
      durationMs: Math.max(1, Date.now() - locStart),
    });

    for (const candidateMatch of scoredMatches) {
      const duplicate = existingMatches.some(
        (m) =>
          m.lostItemId === candidateMatch.lostItemId &&
          m.foundItemId === candidateMatch.foundItemId
      );
      if (duplicate) {
        skippedDuplicateMatches += 1;
        continue;
      }

      const matchRecord = await store.create('matches', {
        ...candidateMatch,
        status: 'Match Found',
        verificationId: null,
        recovery: {
          meetingLocation: '',
          meetingTime: '',
          notes: '',
          ownerConfirmed: false,
          finderConfirmed: false,
        },
      });
      existingMatches.push(matchRecord);
      createdMatches.push(matchRecord);

      if (candidateMatch.totalScore >= 70) {
        const lostItem =
          itemType === 'lost'
            ? savedItem
            : candidates.find((c) => c.id === candidateMatch.lostItemId);
        const foundItem =
          itemType === 'found'
            ? savedItem
            : candidates.find((c) => c.id === candidateMatch.foundItemId);

        if (lostItem && lostItem.status === 'open') {
          await store.updateById('lostItems', lostItem.id, { status: 'matched' });
        }
        if (foundItem && foundItem.status === 'open') {
          await store.updateById('foundItems', foundItem.id, { status: 'matched' });
        }
      }
    }

    matchingCompleted = true;
    const matchSummary =
      createdMatches.length > 0
        ? `Evaluated ${candidates.length} opposite reports; created ${createdMatches.length} match(es) (top ${createdMatches[0].totalScore}/100).`
        : `Evaluated ${candidates.length} opposite reports; 0 new matches scored >= 50${
            skippedDuplicateMatches > 0 ? ` (${skippedDuplicateMatches} duplicate skipped)` : ''
          }.`;

    agentSteps.push({ agent: 'matchingAgent', status: 'success', reason: matchSummary });
    await logAgentExecution({
      agentName: 'matchingAgent',
      status: 'success',
      mode: 'deterministic',
      taskPerformed: `Score "${savedItem.title}" against ${candidates.length} opposite reports`,
      executionResult: matchSummary,
      durationMs: Date.now() - matchStart,
    });
  } catch (err) {
    const safeErr = sanitizeErrorText(err);
    agentSteps.push({
      agent: 'matchingAgent',
      status: 'failed',
      reason: `Matching failed safely (${safeErr}); report remains saved.`,
    });
    await logAgentExecution({
      agentName: 'matchingAgent',
      status: 'error',
      mode: 'deterministic',
      taskPerformed: `Match "${savedItem.title}" against opposite reports`,
      executionResult: 'Matching failed safely without crashing report intake.',
      durationMs: Date.now() - matchStart,
      error: safeErr,
    });
  }

  // 5. Ownership Verification Agent readiness (NEVER auto-approves ownership)
  if (createdMatches.length === 0) {
    agentSteps.push({
      agent: 'ownershipVerificationAgent',
      status: 'skipped',
      reason: 'No new potential matches to verify yet.',
    });
  } else {
    const questionCount =
      itemType === 'lost'
        ? getPublicVerificationQuestions(savedItem).length
        : createdMatches.reduce((max, m) => {
            const lItem = candidates.find((c) => c.id === m.lostItemId);
            return Math.max(max, getPublicVerificationQuestions(lItem).length);
          }, 0);
    const verifSummary =
      questionCount > 0
        ? `Verification available for ${createdMatches.length} match(es) via secure API (${questionCount} private question(s); owner/admin approval required).`
        : `Verification available via secure manual review for ${createdMatches.length} match(es) (ownership never auto-approved).`;
    agentSteps.push({
      agent: 'ownershipVerificationAgent',
      status: 'ready',
      reason: verifSummary,
    });
    await logAgentExecution({
      agentName: 'ownershipVerificationAgent',
      status: 'success',
      mode: 'deterministic',
      taskPerformed: `Prepare secure verification availability for ${createdMatches.length} match(es)`,
      executionResult: verifSummary,
      durationMs: 1,
    });
  }

  // 6. Notification & Recovery Agent (relevant users only, deduplicated, fault-isolated)
  let notificationsSent = 0;
  let notificationsSkipped = 0;
  if (createdMatches.length === 0) {
    agentSteps.push({
      agent: 'notificationRecoveryAgent',
      status: 'skipped',
      reason: 'No new matches discovered; no notifications dispatched.',
    });
  } else {
    const notifStart = Date.now();
    try {
      for (const matchRecord of createdMatches) {
        const lostItem =
          itemType === 'lost'
            ? savedItem
            : candidates.find((c) => c.id === matchRecord.lostItemId);
        const foundItem =
          itemType === 'found'
            ? savedItem
            : candidates.find((c) => c.id === matchRecord.foundItemId);

        if (lostItem && foundItem) {
          const outcome = await runNotifyMatchFound({
            match: matchRecord,
            lostItem,
            foundItem,
          });
          notificationsSent += outcome?.sentCount || 0;
          notificationsSkipped += outcome?.skippedCount || 0;
        }
      }
      const notifSummary = `Dispatched ${notificationsSent} notification(s) to relevant users (${notificationsSkipped} duplicate skipped).`;
      agentSteps.push({
        agent: 'notificationRecoveryAgent',
        status: 'success',
        reason: notifSummary,
      });
      await logAgentExecution({
        agentName: 'notificationRecoveryAgent',
        status: 'success',
        mode: 'deterministic',
        taskPerformed: `Notify relevant users for ${createdMatches.length} new match(es)`,
        executionResult: notifSummary,
        durationMs: Date.now() - notifStart,
      });
    } catch (err) {
      const safeErr = sanitizeErrorText(err);
      agentSteps.push({
        agent: 'notificationRecoveryAgent',
        status: 'failed',
        reason: `Notification dispatch failed safely (${safeErr}).`,
      });
      await logAgentExecution({
        agentName: 'notificationRecoveryAgent',
        status: 'error',
        mode: 'deterministic',
        taskPerformed: `Send match notifications for ${createdMatches.length} match(es)`,
        executionResult: 'Notification failure isolated; matches remain saved.',
        durationMs: Date.now() - notifStart,
        error: safeErr,
      });
    }
  }

  const totalDurationMs = Date.now() - pipelineStart;
  const anyFailure = agentSteps.some((s) => s.status === 'failed');
  const orchestration = {
    pipelineStatus: anyFailure ? 'completed_with_warnings' : 'completed',
    durationMs: totalDurationMs,
    agents: agentSteps,
    matchingCompleted,
    matchesFound: createdMatches.length,
    notificationsGenerated: notificationsSent,
  };

  await logAgentExecution({
    agentName: 'masterOrchestrator',
    status: anyFailure ? 'fallback' : 'success',
    mode: 'deterministic',
    taskPerformed: `Orchestrate ${itemType} report "${savedItem.title}"`,
    executionResult: `Completed in ${totalDurationMs}ms | Matches: ${createdMatches.length} | Notifications: ${notificationsSent}`,
    durationMs: totalDurationMs,
  });

  return {
    item: savedItem,
    matches: createdMatches,
    imageAnalysis,
    descriptionAnalysis: descAnalysis,
    orchestration,
  };
}

/**
 * Re-run matching across all open/matched lost and found items, reusing existing analyses
 * and preventing duplicate matches and duplicate notifications.
 */
async function runGlobalRematch() {
  const start = Date.now();
  const lostItems = await store.getAll('lostItems');
  const foundItems = await store.getAll('foundItems');
  const existingMatches = await store.getAll('matches');

  let newMatchesCount = 0;
  let skippedDuplicates = 0;
  let notificationsSent = 0;

  for (const lost of lostItems) {
    if (lost.status === 'recovered' || lost.status === 'closed' || lost.status === 'flagged') {
      continue;
    }

    // Reuse existing analysis if present; compute only if missing
    let lostForMatch = lost;
    if (!isValidDescriptionAnalysis(lost.aiDescriptionAnalysis)) {
      const desc = await analyzeDescription({
        title: lost.title,
        description: lost.description,
        category: lost.category,
        color: lost.color,
        brand: lost.brand,
        distinctiveFeatures: lost.distinctiveFeatures,
      });
      lostForMatch = await store.updateById('lostItems', lost.id, { aiDescriptionAnalysis: desc });
    }

    const candidates = findPotentialMatches(lostForMatch, foundItems);
    for (const candidate of candidates) {
      const exists = existingMatches.some(
        (m) => m.lostItemId === candidate.lostItemId && m.foundItemId === candidate.foundItemId
      );
      if (exists) {
        skippedDuplicates += 1;
        continue;
      }

      const created = await store.create('matches', {
        ...candidate,
        status: 'Match Found',
        verificationId: null,
        recovery: {
          meetingLocation: '',
          meetingTime: '',
          notes: '',
          ownerConfirmed: false,
          finderConfirmed: false,
        },
      });
      existingMatches.push(created);
      newMatchesCount += 1;

      const found = foundItems.find((f) => f.id === candidate.foundItemId);
      if (found) {
        try {
          const outcome = await notifyMatchFound({ match: created, lostItem: lostForMatch, foundItem: found });
          notificationsSent += outcome?.sentCount || 0;
        } catch (err) {
          console.warn('[masterOrchestrator] Rematch notify error:', err.message);
        }
      }
    }
  }

  const durationMs = Date.now() - start;
  const summary = `Discovered ${newMatchesCount} new match(es), skipped ${skippedDuplicates} duplicate(s), sent ${notificationsSent} notification(s).`;

  await logAgentExecution({
    agentName: 'masterOrchestrator',
    status: 'success',
    mode: 'deterministic',
    taskPerformed: `Global re-match scan (${lostItems.length} lost × ${foundItems.length} found)`,
    executionResult: summary,
    durationMs,
  });

  return {
    newMatchesCount,
    skippedDuplicates,
    notificationsGenerated: notificationsSent,
    totalMatches: existingMatches.length,
    durationMs,
  };
}

module.exports = {
  logAgentExecution,
  processNewItemReport,
  runGlobalRematch,
  isValidImageAnalysis,
  isValidDescriptionAnalysis,
};
