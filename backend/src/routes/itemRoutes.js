const express = require('express');
const {
  createLostItem,
  createFoundItem,
  listItems,
  getItemById,
  previewImageAnalysis,
  getPublicStats,
} = require('../controllers/itemController');
const { authenticate, optionalAuth } = require('../middleware/authMiddleware');
const { upload } = require('../services/storageService');

const router = express.Router();

router.get('/stats', getPublicStats);
router.get('/items', optionalAuth, listItems);
router.get('/items/:type/:id', optionalAuth, getItemById);
router.post('/lost-items', authenticate, upload.single('image'), createLostItem);
router.post('/found-items', authenticate, upload.single('image'), createFoundItem);
router.post('/ai/analyze-image', authenticate, upload.single('image'), previewImageAnalysis);

module.exports = router;
