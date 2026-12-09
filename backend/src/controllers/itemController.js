const fs = require('fs');
const store = require('../services/storeService');
const { storeUploadedImage } = require('../services/storageService');
const { buildHashedVerificationQuestions } = require('../agents/ownershipVerificationAgent');
const { analyzeImage } = require('../agents/imageAnalysisAgent');
const { processNewItemReport, logAgentExecution } = require('../agents/masterOrchestrator');

function sanitizeItem(item) {
  if (!item) return null;
  const copy = { ...item };
  if (Array.isArray(copy.verificationQuestions)) {
    copy.verificationQuestions = copy.verificationQuestions.map((q) => ({
      question: q.question,
    }));
  }
  return copy;
}

function parseJsonField(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val !== 'string') return val;
  try {
    return JSON.parse(val);
  } catch {
    return fallback;
  }
}

function buildItemPayload(req, uploaded) {
  const {
    title,
    category,
    description,
    dateTime,
    address,
    lat,
    lng,
    distinctiveFeatures,
    color,
    brand,
    contactPreference,
    verificationQuestions,
    editedImageAnalysis,
  } = req.body;

  if (!title || !category || !description || !dateTime || !address) {
    const err = new Error('Title, category, description, date/time, and location address are required.');
    err.statusCode = 400;
    throw err;
  }

  const parsedFeatures = Array.isArray(distinctiveFeatures)
    ? distinctiveFeatures
    : typeof distinctiveFeatures === 'string'
    ? distinctiveFeatures.startsWith('[')
      ? parseJsonField(distinctiveFeatures, [])
      : distinctiveFeatures
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
    : [];

  const rawQuestions = parseJsonField(verificationQuestions, []);
  const hashedQuestions = buildHashedVerificationQuestions(rawQuestions);

  const parsedLat = Number(lat);
  const parsedLng = Number(lng);

  const parsedEditedImage = parseJsonField(editedImageAnalysis, null);

  return {
    userId: req.user.id,
    reporterName: req.user.name,
    title: String(title).trim(),
    category: String(category).trim(),
    description: String(description).trim(),
    imageUrl: uploaded?.imageUrl || '',
    dateTime: new Date(dateTime).toISOString(),
    location: {
      address: String(address).trim(),
      lat: Number.isFinite(parsedLat) ? parsedLat : 37.7749,
      lng: Number.isFinite(parsedLng) ? parsedLng : -122.4194,
    },
    distinctiveFeatures: parsedFeatures,
    color: color ? String(color).trim() : 'Unknown',
    brand: brand ? String(brand).trim() : 'Unknown',
    contactPreference: contactPreference ? String(contactPreference).trim() : 'In-app messaging',
    verificationQuestions: hashedQuestions,
    editedImageAnalysis: parsedEditedImage,
    flaggedReason: '',
  };
}

async function createLostItem(req, res, next) {
  try {
    const uploaded = await storeUploadedImage(req.file);
    const payload = buildItemPayload(req, uploaded);
    const result = await processNewItemReport({
      itemData: payload,
      itemType: 'lost',
      uploadedFile: req.file
        ? { localPath: uploaded.localPath, mimeType: req.file.mimetype }
        : null,
    });
    return res.status(201).json({
      item: sanitizeItem(result.item),
      matches: result.matches,
      imageAnalysis: result.imageAnalysis,
      descriptionAnalysis: result.descriptionAnalysis,
      orchestration: result.orchestration,
    });
  } catch (err) {
    return next(err);
  }
}

async function createFoundItem(req, res, next) {
  try {
    const uploaded = await storeUploadedImage(req.file);
    const payload = buildItemPayload(req, uploaded);
    const result = await processNewItemReport({
      itemData: payload,
      itemType: 'found',
      uploadedFile: req.file
        ? { localPath: uploaded.localPath, mimeType: req.file.mimetype }
        : null,
    });
    return res.status(201).json({
      item: sanitizeItem(result.item),
      matches: result.matches,
      imageAnalysis: result.imageAnalysis,
      descriptionAnalysis: result.descriptionAnalysis,
      orchestration: result.orchestration,
    });
  } catch (err) {
    return next(err);
  }
}

async function listItems(req, res, next) {
  try {
    const { type, category, search, status, mine } = req.query;
    const filter = {};
    if (mine === 'true' && req.user) filter.userId = req.user.id;
    if (category && category !== 'All') filter.category = String(category);
    if (status && status !== 'All') filter.status = String(status);

    const lost = type === 'found' ? [] : await store.findWhere('lostItems', filter);
    const found = type === 'lost' ? [] : await store.findWhere('foundItems', filter);

    let combined = [
      ...lost.map((i) => ({ ...sanitizeItem(i), type: 'lost' })),
      ...found.map((i) => ({ ...sanitizeItem(i), type: 'found' })),
    ];

    if (search && String(search).trim()) {
      const q = String(search).toLowerCase().trim();
      combined = combined.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q) ||
          (i.brand || '').toLowerCase().includes(q) ||
          (i.color || '').toLowerCase().includes(q) ||
          (i.location?.address || '').toLowerCase().includes(q)
      );
    }

    combined.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return res.json({ items: combined });
  } catch (err) {
    return next(err);
  }
}

async function getItemById(req, res, next) {
  try {
    const { type, id } = req.params;
    const collection = type === 'lost' ? 'lostItems' : type === 'found' ? 'foundItems' : null;
    if (!collection) {
      return res.status(400).json({ error: 'Item type must be "lost" or "found".' });
    }
    const item = await store.findById(collection, id);
    if (!item) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    const relatedMatches = await store.findWhere(
      'matches',
      type === 'lost' ? { lostItemId: id } : { foundItemId: id }
    );

    return res.json({
      item: { ...sanitizeItem(item), type },
      relatedMatches,
    });
  } catch (err) {
    return next(err);
  }
}

async function previewImageAnalysis(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload an image file to analyze.' });
    }
    const uploaded = await storeUploadedImage(req.file);
    let analysis;
    try {
      analysis = await analyzeImage({
        imagePath: uploaded.localPath,
        mimeType: req.file.mimetype,
        hints: {
          title: req.body.title || '',
          category: req.body.category || '',
          color: req.body.color || '',
          brand: req.body.brand || '',
        },
      });
    } catch (validationErr) {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      throw validationErr;
    }

    await logAgentExecution({
      agentName: 'imageAnalysisAgent',
      status: analysis.mode === 'gemini' ? 'success' : 'fallback',
      mode: analysis.mode,
      taskPerformed: 'Live preview image analysis during item reporting',
      executionResult: `Detected ${analysis.category} / ${analysis.itemType} (${analysis.analysisMode || analysis.mode} mode).`,
      durationMs: analysis.durationMs || 0,
      error: analysis.fallbackReason || null,
    });

    return res.json({
      imageUrl: uploaded.imageUrl,
      storageMode: uploaded.storageMode,
      analysis,
    });
  } catch (err) {
    return next(err);
  }
}

async function getPublicStats(_req, res, next) {
  try {
    const [lostCount, foundCount, matchesCount, recoveredCount] = await Promise.all([
      store.count('lostItems'),
      store.count('foundItems'),
      store.count('matches'),
      store.count('matches', { status: 'Successfully Recovered' }),
    ]);
    return res.json({
      totalReports: lostCount + foundCount,
      lostCount,
      foundCount,
      matchesCount,
      recoveredCount,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  sanitizeItem,
  createLostItem,
  createFoundItem,
  listItems,
  getItemById,
  previewImageAnalysis,
  getPublicStats,
};
