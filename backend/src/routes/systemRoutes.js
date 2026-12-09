const express = require('express');
const {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getAgentActivity,
  getAdminOverview,
  flagReport,
  unflagReport,
  deleteReport,
} = require('../controllers/systemController');
const { authenticate, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/notifications', authenticate, listNotifications);
router.patch('/notifications/read-all', authenticate, markAllNotificationsRead);
router.patch('/notifications/:id/read', authenticate, markNotificationRead);

router.get('/agents/activity', getAgentActivity);

router.get('/admin/overview', authenticate, requireAdmin, getAdminOverview);
router.post('/admin/reports/:type/:id/flag', authenticate, requireAdmin, flagReport);
router.post('/admin/reports/:type/:id/unflag', authenticate, requireAdmin, unflagReport);
router.delete('/admin/reports/:type/:id', authenticate, requireAdmin, deleteReport);

module.exports = router;
