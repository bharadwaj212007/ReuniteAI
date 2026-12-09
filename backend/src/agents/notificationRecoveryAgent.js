const store = require('../services/storeService');

let socketIo = null;

function setSocketIo(io) {
  socketIo = io;
}

function getSocketIo() {
  return socketIo;
}

async function sendNotification({ userId, type, title, message, matchId = null, deduplicate = false }) {
  if (!userId) return { notification: null, skippedDuplicate: false };

  if (deduplicate && matchId) {
    const existing = await store.findOne('notifications', { userId, type, matchId });
    if (existing) {
      return { notification: existing, skippedDuplicate: true };
    }
  }

  const notif = await store.create('notifications', {
    userId,
    type,
    title,
    message,
    matchId,
    read: false,
  });

  if (socketIo) {
    socketIo.to(`user:${userId}`).emit('notification', notif);
    socketIo.emit('notification:created', { userId, notification: notif });
  }
  return { notification: notif, skippedDuplicate: false };
}

async function notifyMatchFound({ match, lostItem, foundItem }) {
  const results = [];

  const r1 = await sendNotification({
    userId: match.lostUserId,
    type: 'match_found',
    title: `${match.tier} (${match.totalScore}/100)`,
    message: `Your lost "${lostItem.title}" matched "${foundItem.title}" near ${foundItem.location?.address || 'reported area'}.`,
    matchId: match.id,
    deduplicate: true,
  });
  results.push(r1);

  if (match.foundUserId && match.foundUserId !== match.lostUserId) {
    const r2 = await sendNotification({
      userId: match.foundUserId,
      type: 'match_found',
      title: `Potential Match Found (${match.totalScore}/100)`,
      message: `Your found report "${foundItem.title}" matched lost report "${lostItem.title}".`,
      matchId: match.id,
      deduplicate: true,
    });
    results.push(r2);
  }

  return {
    sentCount: results.filter((r) => r.notification && !r.skippedDuplicate).length,
    skippedCount: results.filter((r) => r.skippedDuplicate).length,
  };
}

async function notifyVerificationSubmitted({ match, verification }) {
  const targetUsers = Array.from(new Set([match.lostUserId, match.foundUserId, verification.claimantUserId]));
  const titleMap = {
    passed_review_required: 'Verification Ready for Owner Review',
    pending: 'Verification Pending Owner/Admin Review',
    needs_manual_review: 'Verification Requires Manual Review',
    failed: 'Verification Attempt Unsuccessful',
    approved: 'Ownership Verification Approved',
  };
  for (const uid of targetUsers) {
    if (!uid) continue;
    await sendNotification({
      userId: uid,
      type: 'verification_submitted',
      title: titleMap[verification.status] || 'Verification Update',
      message: verification.reviewNote,
      matchId: match.id,
    });
  }
}

async function notifyVerificationDecision({ match, approved }) {
  const targetUsers = Array.from(new Set([match.lostUserId, match.foundUserId]));
  for (const uid of targetUsers) {
    await sendNotification({
      userId: uid,
      type: approved ? 'verification_approved' : 'verification_rejected',
      title: approved ? 'Verification Approved — Ready for Handover' : 'Verification Rejected',
      message: approved
        ? 'Ownership verification has been approved. You can now schedule item recovery & handover.'
        : 'Ownership verification was rejected after review.',
      matchId: match.id,
    });
  }
}

async function notifyRecoveryUpdate({ match, title, message }) {
  const targetUsers = Array.from(new Set([match.lostUserId, match.foundUserId]));
  for (const uid of targetUsers) {
    await sendNotification({
      userId: uid,
      type: 'recovery_update',
      title,
      message,
      matchId: match.id,
    });
  }
}

module.exports = {
  setSocketIo,
  getSocketIo,
  sendNotification,
  notifyMatchFound,
  notifyVerificationSubmitted,
  notifyVerificationDecision,
  notifyRecoveryUpdate,
};
