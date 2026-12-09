const store = require('../services/storeService');
const { sanitizeItem } = require('./itemController');
const { runGlobalRematch, logAgentExecution } = require('../orchestrator/masterOrchestrator');
const {
  MAX_VERIFICATION_ATTEMPTS,
  getPublicVerificationQuestions,
  evaluateVerificationSubmission,
} = require('../agents/ownershipVerificationAgent');
const {
  notifyVerificationSubmitted,
  notifyVerificationDecision,
  notifyRecoveryUpdate,
} = require('../agents/notificationRecoveryAgent');

async function hydrateMatch(match) {
  const [lostItem, foundItem, verification] = await Promise.all([
    store.findById('lostItems', match.lostItemId),
    store.findById('foundItems', match.foundItemId),
    match.verificationId ? store.findById('verifications', match.verificationId) : null,
  ]);
  return {
    ...match,
    lostItem: lostItem ? { ...sanitizeItem(lostItem), type: 'lost' } : null,
    foundItem: foundItem ? { ...sanitizeItem(foundItem), type: 'found' } : null,
    verification,
  };
}

async function listMatches(req, res, next) {
  try {
    const { mine } = req.query;
    const filter =
      mine === 'true' && req.user && req.user.role !== 'admin'
        ? { $or: [{ lostUserId: req.user.id }, { foundUserId: req.user.id }] }
        : {};
    const matches = await store.findWhere('matches', filter);
    const hydrated = await Promise.all(matches.map(hydrateMatch));
    return res.json({
      matches: hydrated,
      disclaimer:
        'Match scores are heuristic similarity signals (not calibrated probabilities or proof of ownership). Always complete ownership verification before handover.',
    });
  } catch (err) {
    return next(err);
  }
}

async function getMatchById(req, res, next) {
  try {
    const match = await store.findById('matches', req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match record not found.' });
    }
    const hydrated = await hydrateMatch(match);
    return res.json({ match: hydrated });
  } catch (err) {
    return next(err);
  }
}

async function triggerRematch(_req, res, next) {
  try {
    const result = await runGlobalRematch();
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

async function getVerificationQuestions(req, res, next) {
  try {
    const match = await store.findById('matches', req.params.matchId);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const lostItem = await store.findById('lostItems', match.lostItemId);
    const questions = getPublicVerificationQuestions(lostItem);
    const existingVerification = match.verificationId
      ? await store.findById('verifications', match.verificationId)
      : null;

    const userVerifs = await store.findWhere('verifications', {
      matchId: match.id,
      claimantUserId: req.user.id,
    });
    const attemptsUsed = userVerifs.reduce(
      (max, v) => Math.max(max, Number(v.attemptCount || 1)),
      0
    );

    const isOwner = req.user.id === match.lostUserId;
    const isAdmin = req.user.role === 'admin';
    const isLockedStatus =
      existingVerification &&
      ['pending', 'passed_review_required', 'needs_manual_review', 'approved'].includes(
        existingVerification.status
      );

    return res.json({
      matchId: match.id,
      questions,
      existingVerification,
      attemptsUsed,
      maxAttempts: MAX_VERIFICATION_ATTEMPTS,
      canSubmit: !isOwner && !isLockedStatus && attemptsUsed < MAX_VERIFICATION_ATTEMPTS,
      canReview: isOwner || isAdmin,
    });
  } catch (err) {
    return next(err);
  }
}

async function listVerifications(req, res, next) {
  try {
    const filter =
      req.user.role === 'admin'
        ? {}
        : { $or: [{ ownerUserId: req.user.id }, { claimantUserId: req.user.id }] };
    const filtered = await store.findWhere('verifications', filter);

    const hydrated = await Promise.all(
      filtered.map(async (v) => {
        const match = await store.findById('matches', v.matchId);
        const lostItem = match ? await store.findById('lostItems', match.lostItemId) : null;
        const foundItem = match ? await store.findById('foundItems', match.foundItemId) : null;
        return {
          ...v,
          lostTitle: lostItem?.title || '',
          foundTitle: foundItem?.title || '',
          matchScore: match?.totalScore || 0,
          matchStatus: match?.status || '',
        };
      })
    );

    return res.json({ verifications: hydrated });
  } catch (err) {
    return next(err);
  }
}

async function submitVerification(req, res, next) {
  try {
    const start = Date.now();
    const match = await store.findById('matches', req.params.matchId);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }

    // Security: Prevent owners from claiming their own lost reports
    if (req.user.id === match.lostUserId) {
      return res.status(403).json({
        error: 'Report owners cannot submit a verification claim on their own lost report.',
      });
    }

    const lostItem = await store.findById('lostItems', match.lostItemId);
    if (!lostItem) {
      return res.status(404).json({ error: 'Associated lost item not found.' });
    }

    // Check attempt limits & existing active verification
    const priorForUser = await store.findWhere('verifications', {
      matchId: match.id,
      claimantUserId: req.user.id,
    });
    const currentVerif = match.verificationId
      ? await store.findById('verifications', match.verificationId)
      : null;

    if (
      currentVerif &&
      ['pending', 'passed_review_required', 'needs_manual_review', 'approved'].includes(
        currentVerif.status
      )
    ) {
      return res.status(400).json({
        error: 'A verification request for this match is already pending review or approved.',
      });
    }

    const attemptsUsed = priorForUser.reduce(
      (max, v) => Math.max(max, Number(v.attemptCount || 1)),
      0
    );

    if (attemptsUsed >= MAX_VERIFICATION_ATTEMPTS) {
      return res.status(429).json({
        error: `Maximum verification attempts (${MAX_VERIFICATION_ATTEMPTS}) reached for this match. Please contact an administrator for manual review.`,
      });
    }

    const { answers = [], claimantNote = '' } = req.body;
    if (!Array.isArray(answers)) {
      return res.status(400).json({ error: 'Answers must be submitted as an array.' });
    }
    const safeNote = String(claimantNote || '').trim().slice(0, 500);

    const evaluation = evaluateVerificationSubmission({
      lostItem,
      submittedAnswers: answers,
      claimantNote: safeNote,
    });

    const nextAttemptCount = attemptsUsed + 1;
    let verification;
    if (priorForUser.length > 0 && priorForUser[0].status === 'failed') {
      verification = await store.updateById('verifications', priorForUser[0].id, {
        submittedAt: new Date().toISOString(),
        attemptCount: nextAttemptCount,
        claimantNote: safeNote,
        ...evaluation,
      });
    } else {
      verification = await store.create('verifications', {
        matchId: match.id,
        claimantUserId: req.user.id,
        claimantName: req.user.name,
        ownerUserId: match.lostUserId,
        questions: getPublicVerificationQuestions(lostItem),
        submittedAt: new Date().toISOString(),
        attemptCount: nextAttemptCount,
        claimantNote: safeNote,
        ...evaluation,
      });
    }

    const nextMatchStatus =
      evaluation.status === 'passed_review_required' || evaluation.status === 'pending'
        ? 'Verification Pending'
        : 'Match Found';

    const updatedMatch = await store.updateById('matches', match.id, {
      verificationId: verification.id,
      status: nextMatchStatus,
    });

    await notifyVerificationSubmitted({ match: updatedMatch, verification });

    await logAgentExecution({
      agentName: 'ownershipVerificationAgent',
      status: 'success',
      mode: 'deterministic',
      taskPerformed: `Evaluate verification attempt #${nextAttemptCount} for match ${match.id}`,
      executionResult: `Outcome: ${verification.status} (${verification.matchedCount}/${verification.totalQuestions} correct; owner/admin review required).`,
      durationMs: Date.now() - start,
    });

    return res.status(201).json({
      verification,
      attemptsUsed: nextAttemptCount,
      maxAttempts: MAX_VERIFICATION_ATTEMPTS,
      match: await hydrateMatch(updatedMatch),
    });
  } catch (err) {
    return next(err);
  }
}

async function reviewVerification(req, res, next) {
  try {
    const { decision, note } = req.body;
    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be "approved" or "rejected".' });
    }
    const verification = await store.findById('verifications', req.params.id);
    if (!verification) {
      return res.status(404).json({ error: 'Verification record not found.' });
    }
    const match = await store.findById('matches', verification.matchId);
    if (!match) {
      return res.status(404).json({ error: 'Associated match not found.' });
    }

    // Security: ONLY the original lost item owner or an admin can approve/reject claims
    const isAllowed =
      req.user.role === 'admin' || req.user.id === match.lostUserId;
    if (!isAllowed) {
      return res.status(403).json({
        error: 'Only the original lost-item owner or an administrator can approve or reject verification claims.',
      });
    }

    const updatedVerification = await store.updateById('verifications', verification.id, {
      status: decision,
      reviewNote: note
        ? String(note).trim().slice(0, 400)
        : `Manually ${decision} by ${req.user.name}.`,
    });

    const updatedMatch = await store.updateById('matches', match.id, {
      status: decision === 'approved' ? 'Verification Approved' : 'Rejected',
    });

    await notifyVerificationDecision({
      match: updatedMatch,
      approved: decision === 'approved',
    });

    await logAgentExecution({
      agentName: 'ownershipVerificationAgent',
      status: 'success',
      mode: 'deterministic',
      taskPerformed: `Manual verification review for match ${match.id}`,
      executionResult: `Verification ${decision} by ${req.user.name}.`,
      durationMs: 4,
    });

    return res.json({
      verification: updatedVerification,
      match: await hydrateMatch(updatedMatch),
    });
  } catch (err) {
    return next(err);
  }
}

async function scheduleHandover(req, res, next) {
  try {
    const match = await store.findById('matches', req.params.matchId);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const { meetingLocation, meetingTime, notes } = req.body;
    if (!meetingLocation || !meetingTime) {
      return res.status(400).json({ error: 'Meeting location and meeting time are required.' });
    }

    const updated = await store.updateById('matches', match.id, {
      status: 'Handover Scheduled',
      recovery: {
        ...(match.recovery || {}),
        meetingLocation: String(meetingLocation).trim(),
        meetingTime: String(meetingTime).trim(),
        notes: notes ? String(notes).trim() : '',
      },
    });

    await notifyRecoveryUpdate({
      match: updated,
      title: 'Handover Scheduled',
      message: `Handover proposed at "${meetingLocation}" on ${meetingTime}.`,
    });

    await logAgentExecution({
      agentName: 'notificationRecoveryAgent',
      status: 'success',
      mode: 'deterministic',
      taskPerformed: `Schedule handover for match ${match.id}`,
      executionResult: `Handover scheduled at ${meetingLocation}.`,
      durationMs: 3,
    });

    return res.json({ match: await hydrateMatch(updated) });
  } catch (err) {
    return next(err);
  }
}

async function confirmHandover(req, res, next) {
  try {
    const match = await store.findById('matches', req.params.matchId);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }

    const role = req.body.role || (req.user.id === match.lostUserId ? 'owner' : 'finder');
    const recovery = { ...(match.recovery || {}) };
    if (role === 'owner' || req.user.id === match.lostUserId) {
      recovery.ownerConfirmed = true;
    }
    if (role === 'finder' || req.user.id === match.foundUserId) {
      recovery.finderConfirmed = true;
    }
    // Allow admin or single-user demo confirmation override if requested explicitly
    if (req.user.role === 'admin' && req.body.forceComplete) {
      recovery.ownerConfirmed = true;
      recovery.finderConfirmed = true;
    }

    const bothConfirmed = Boolean(recovery.ownerConfirmed && recovery.finderConfirmed);
    const nextStatus = bothConfirmed ? 'Successfully Recovered' : match.status;

    const updated = await store.updateById('matches', match.id, {
      recovery,
      status: nextStatus,
    });

    if (bothConfirmed) {
      await store.updateById('lostItems', match.lostItemId, { status: 'recovered' });
      await store.updateById('foundItems', match.foundItemId, { status: 'recovered' });
    }

    await notifyRecoveryUpdate({
      match: updated,
      title: bothConfirmed ? 'Item Successfully Recovered!' : 'Handover Confirmation Recorded',
      message: bothConfirmed
        ? 'Both parties confirmed item handover. Case marked as Successfully Recovered.'
        : 'One party confirmed handover. Waiting for the other party to confirm.',
    });

    await logAgentExecution({
      agentName: 'notificationRecoveryAgent',
      status: 'success',
      mode: 'deterministic',
      taskPerformed: `Record handover confirmation for match ${match.id}`,
      executionResult: bothConfirmed
        ? 'Both parties confirmed; item marked Successfully Recovered.'
        : 'Partial confirmation recorded.',
      durationMs: 4,
    });

    return res.json({ match: await hydrateMatch(updated) });
  } catch (err) {
    return next(err);
  }
}

async function closeMatchCase(req, res, next) {
  try {
    const match = await store.findById('matches', req.params.matchId);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const updated = await store.updateById('matches', match.id, { status: 'Closed' });
    await store.updateById('lostItems', match.lostItemId, { status: 'closed' });
    await store.updateById('foundItems', match.foundItemId, { status: 'closed' });

    return res.json({ match: await hydrateMatch(updated) });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listMatches,
  getMatchById,
  triggerRematch,
  listVerifications,
  getVerificationQuestions,
  submitVerification,
  reviewVerification,
  scheduleHandover,
  confirmHandover,
  closeMatchCase,
};
