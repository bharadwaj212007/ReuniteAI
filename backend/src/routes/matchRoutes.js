const express = require('express');
const {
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
} = require('../controllers/matchController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/matches', authenticate, listMatches);
router.post('/matches/rematch', authenticate, triggerRematch);
router.get('/matches/:id', authenticate, getMatchById);

router.get('/verifications', authenticate, listVerifications);
router.get('/verifications/:matchId/questions', authenticate, getVerificationQuestions);
router.post('/verifications/:matchId/submit', authenticate, submitVerification);
router.post('/verifications/:id/review', authenticate, reviewVerification);

router.post('/recovery/:matchId/schedule', authenticate, scheduleHandover);
router.post('/recovery/:matchId/confirm', authenticate, confirmHandover);
router.post('/recovery/:matchId/close', authenticate, closeMatchCase);

module.exports = router;
