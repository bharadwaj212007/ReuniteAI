const store = require('../services/storeService');
const config = require('../config/env');
const { getMongoStatus } = require('../config/db');
const { sanitizeItem } = require('./itemController');

async function listNotifications(req, res, next) {
  try {
    const mine = await store.findWhere('notifications', { userId: req.user.id });
    return res.json({
      notifications: mine,
      unreadCount: mine.filter((n) => !n.read).length,
    });
  } catch (err) {
    return next(err);
  }
}

async function markNotificationRead(req, res, next) {
  try {
    const notif = await store.findById('notifications', req.params.id);
    if (!notif || notif.userId !== req.user.id) {
      return res.status(404).json({ error: 'Notification not found.' });
    }
    const updated = await store.updateById('notifications', notif.id, { read: true });
    return res.json({ notification: updated });
  } catch (err) {
    return next(err);
  }
}

async function markAllNotificationsRead(req, res, next) {
  try {
    const markedCount = await store.updateWhere(
      'notifications',
      { userId: req.user.id, read: false },
      { read: true }
    );
    return res.json({ markedCount });
  } catch (err) {
    return next(err);
  }
}

async function getAgentActivity(_req, res, next) {
  try {
    const logs = await store.getAll('agentLogs', { limit: 60 });
    const agentNames = [
      'masterOrchestrator',
      'imageAnalysisAgent',
      'descriptionAgent',
      'locationTimeAgent',
      'matchingAgent',
      'ownershipVerificationAgent',
      'notificationRecoveryAgent',
    ];

    const summary = agentNames.map((name) => {
      const latest = logs.find((l) => l.agentName === name);
      return {
        agentName: name,
        status: latest ? latest.status : 'idle',
        mode: latest
          ? latest.mode
          : name === 'imageAnalysisAgent' || name === 'descriptionAgent'
          ? config.hasGemini
            ? 'gemini'
            : 'fallback'
          : 'deterministic',
        lastExecution: latest ? latest.createdAt : null,
        taskPerformed: latest ? latest.taskPerformed : 'Awaiting next trigger',
        executionResult: latest ? latest.executionResult : 'Ready',
        error: latest ? latest.error : null,
      };
    });

    return res.json({
      agents: summary,
      logs: logs.slice(0, 60),
      integrations: {
        geminiConfigured: config.hasGemini,
        geminiModel: config.geminiModel,
        mongoConnected: getMongoStatus(),
        cloudinaryConfigured: config.hasCloudinary,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getAdminOverview(_req, res, next) {
  try {
    const [
      totalUsers,
      totalLostReports,
      totalFoundReports,
      potentialMatches,
      successfullyRecovered,
      lostItems,
      foundItems,
      pendingVerifications,
    ] = await Promise.all([
      store.count('users'),
      store.count('lostItems'),
      store.count('foundItems'),
      store.count('matches'),
      store.count('matches', { status: 'Successfully Recovered' }),
      store.getAll('lostItems', { limit: 20 }),
      store.getAll('foundItems', { limit: 20 }),
      store.findWhere('verifications', {
        status: { $in: ['pending', 'passed_review_required', 'needs_manual_review'] },
      }),
    ]);

    const recentReports = [
      ...lostItems.map((i) => ({ ...sanitizeItem(i), type: 'lost' })),
      ...foundItems.map((i) => ({ ...sanitizeItem(i), type: 'found' })),
    ]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 30);

    return res.json({
      stats: {
        totalUsers,
        totalLostReports,
        totalFoundReports,
        potentialMatches,
        successfullyRecovered,
        pendingReviews: pendingVerifications.length,
      },
      recentReports,
      pendingVerifications,
    });
  } catch (err) {
    return next(err);
  }
}

async function flagReport(req, res, next) {
  try {
    const { type, id } = req.params;
    const { reason = 'Flagged for suspicious or duplicate details' } = req.body;
    const collection = type === 'lost' ? 'lostItems' : 'foundItems';
    const updated = await store.updateById(collection, id, {
      status: 'flagged',
      flaggedReason: String(reason),
    });
    if (!updated) return res.status(404).json({ error: 'Report not found.' });
    return res.json({ item: { ...sanitizeItem(updated), type } });
  } catch (err) {
    return next(err);
  }
}

async function unflagReport(req, res, next) {
  try {
    const { type, id } = req.params;
    const collection = type === 'lost' ? 'lostItems' : 'foundItems';
    const updated = await store.updateById(collection, id, {
      status: 'open',
      flaggedReason: '',
    });
    if (!updated) return res.status(404).json({ error: 'Report not found.' });
    return res.json({ item: { ...sanitizeItem(updated), type } });
  } catch (err) {
    return next(err);
  }
}

async function deleteReport(req, res, next) {
  try {
    const { type, id } = req.params;
    const collection = type === 'lost' ? 'lostItems' : 'foundItems';
    const deleted = await store.deleteById(collection, id);
    if (!deleted) return res.status(404).json({ error: 'Report not found.' });
    return res.json({ deleted: true });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getAgentActivity,
  getAdminOverview,
  flagReport,
  unflagReport,
  deleteReport,
};
