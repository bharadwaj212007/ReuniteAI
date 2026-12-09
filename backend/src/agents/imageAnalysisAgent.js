const fs = require('fs');
const { GoogleGenAI, Type } = require('@google/genai');
const config = require('../config/env');

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const GEMINI_TIMEOUT_MS = 15000;
const SUPPORTED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function sanitizeLogError(err) {
  return String(err?.message || 'Unknown error')
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]')
    .slice(0, 200);
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}
const VALID_CATEGORIES = [
  'Electronics',
  'Wallet & IDs',
  'Keys',
  'Bags & Luggage',
  'Accessories',
  'Clothing',
  'Documents',
  'Other',
  'Unknown',
];

let genAiClient = null;
function getGenAiClient() {
  if (!config.hasGemini) return null;
  if (!genAiClient) {
    genAiClient = new GoogleGenAI({ apiKey: config.geminiApiKey });
  }
  return genAiClient;
}

function detectImageSignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function validateUploadedImageFile(imagePath, mimeType) {
  if (!imagePath || !fs.existsSync(imagePath)) {
    const err = new Error('Uploaded image file not found.');
    err.statusCode = 400;
    throw err;
  }

  if (mimeType && !SUPPORTED_MIME_TYPES.has(mimeType)) {
    const err = new Error('Unsupported image type. Only JPEG, PNG, and WebP images are supported.');
    err.statusCode = 400;
    throw err;
  }

  const stat = fs.statSync(imagePath);
  if (stat.size === 0) {
    const err = new Error('Uploaded image file is empty.');
    err.statusCode = 400;
    throw err;
  }
  if (stat.size > MAX_IMAGE_SIZE_BYTES) {
    const err = new Error('Image file is too large. Maximum allowed size is 5 MB.');
    err.statusCode = 400;
    throw err;
  }

  const buffer = fs.readFileSync(imagePath);
  const detectedMime = detectImageSignature(buffer);
  if (!detectedMime) {
    const err = new Error('Invalid or corrupted image file. Only valid JPEG, PNG, and WebP images are accepted.');
    err.statusCode = 400;
    throw err;
  }

  return { buffer, mimeType: detectedMime };
}

function parseJsonSafe(text) {
  const cleaned = String(text || '')
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  return JSON.parse(cleaned);
}

function normalizeStringArray(val, maxItems = 10) {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .slice(0, maxItems);
}

function validateAndNormalizeAnalysis(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('AI response was not a valid JSON object.');
  }

  const rawCategory = typeof parsed.category === 'string' ? parsed.category.trim() : 'Unknown';
  const category = VALID_CATEGORIES.includes(rawCategory) ? rawCategory : 'Other';
  const itemType =
    typeof parsed.itemType === 'string' && parsed.itemType.trim()
      ? parsed.itemType.trim()
      : 'Unknown';
  const colors = normalizeStringArray(parsed.colors, 6);
  const brand =
    typeof parsed.brand === 'string' && parsed.brand.trim()
      ? parsed.brand.trim()
      : 'Unknown';
  const distinctiveFeatures = normalizeStringArray(parsed.distinctiveFeatures, 10);
  const visibleDamage = normalizeStringArray(parsed.visibleDamage, 8);
  const visualDescription =
    typeof parsed.visualDescription === 'string' && parsed.visualDescription.trim()
      ? parsed.visualDescription.trim()
      : 'Visual features extracted from uploaded image.';

  return {
    category,
    itemType,
    colors,
    brand,
    distinctiveFeatures,
    visibleDamage,
    visualDescription,
  };
}

/**
 * AI Image Analysis Agent
 * Uses official @google/genai SDK when GEMINI_API_KEY is configured and a valid image is uploaded.
 * Falls back transparently in demo mode without inventing invisible details.
 */
async function analyzeImage({ imagePath, mimeType, hints = {}, clientOverride = null }) {
  const startedAt = Date.now();

  if (!imagePath) {
    return {
      ...buildFallbackAnalysis(false, hints),
      durationMs: Date.now() - startedAt,
    };
  }

  const { buffer, mimeType: validatedMime } = validateUploadedImageFile(imagePath, mimeType);
  const client = clientOverride || getGenAiClient();

  if (client) {
    try {
      const prompt = `You are a careful lost-and-found visual inspection agent.
Analyze the uploaded image and extract ONLY what is clearly visible.
Return valid JSON matching this schema:
- category: one of Electronics, Wallet & IDs, Keys, Bags & Luggage, Accessories, Clothing, Documents, Other, Unknown
- itemType: short specific object name (e.g., Smartphone, Wallet, Headphones, Backpack) or Unknown
- colors: array of clearly visible primary colors
- brand: visible brand or logo if readable, otherwise "Unknown"
- distinctiveFeatures: array of visible markings, stickers, patterns, cases, or accessories
- visibleDamage: array of clearly visible scratches, cracks, dents, or wear (empty array if none visible)
- visualDescription: concise factual 1-sentence visual description

Rules:
- Never invent or guess details that cannot be seen in the image.
- Use "Unknown" when uncertain.`;

      const response = await withTimeout(
        client.models.generateContent({
          model: config.geminiModel,
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType: validatedMime,
                    data: buffer.toString('base64'),
                  },
                },
              ],
            },
          ],
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                category: { type: Type.STRING },
                itemType: { type: Type.STRING },
                colors: { type: Type.ARRAY, items: { type: Type.STRING } },
                brand: { type: Type.STRING },
                distinctiveFeatures: { type: Type.ARRAY, items: { type: Type.STRING } },
                visibleDamage: { type: Type.ARRAY, items: { type: Type.STRING } },
                visualDescription: { type: Type.STRING },
              },
              required: [
                'category',
                'itemType',
                'colors',
                'brand',
                'distinctiveFeatures',
                'visibleDamage',
                'visualDescription',
              ],
            },
          },
        }),
        GEMINI_TIMEOUT_MS,
        'Gemini image analysis'
      );

      const rawText = typeof response?.text === 'string' ? response.text : '';
      const parsed = parseJsonSafe(rawText);
      const validated = validateAndNormalizeAnalysis(parsed);

      return {
        ...validated,
        analysisMode: 'gemini',
        mode: 'gemini',
        hasImage: true,
        durationMs: Date.now() - startedAt,
      };
    } catch (err) {
      // Never leak API keys or raw stack traces
      const safeError = 'Gemini image analysis unavailable; demo fallback used.';
      console.warn('[imageAnalysisAgent] Gemini call failed, using fallback:', sanitizeLogError(err));
      return {
        ...buildFallbackAnalysis(true, hints),
        fallbackReason: safeError,
        durationMs: Date.now() - startedAt,
      };
    }
  }

  return {
    ...buildFallbackAnalysis(true, hints),
    fallbackReason: 'GEMINI_API_KEY not configured; running in demo fallback mode.',
    durationMs: Date.now() - startedAt,
  };
}

function buildFallbackAnalysis(hasImage, hints = {}) {
  if (!hasImage) {
    return {
      category: 'Unknown',
      itemType: 'Unknown',
      colors: [],
      brand: 'Unknown',
      distinctiveFeatures: [],
      visibleDamage: [],
      visualDescription: 'No image uploaded; visual attributes unavailable.',
      analysisMode: 'demo-fallback',
      mode: 'fallback',
      hasImage: false,
    };
  }

  const colors = [];
  if (hints.color && hints.color.toLowerCase() !== 'unknown') {
    colors.push(hints.color);
  }
  const features = Array.isArray(hints.distinctiveFeatures)
    ? hints.distinctiveFeatures.filter(Boolean)
    : [];

  return {
    category: hints.category || 'Unknown',
    itemType: hints.title ? inferItemTypeFromText(hints.title) : 'Unknown',
    colors,
    brand: hints.brand || 'Unknown',
    distinctiveFeatures: features,
    visibleDamage: [],
    visualDescription:
      'Demo fallback mode (Gemini API key not active): image stored safely without inventing visual details.',
    analysisMode: 'demo-fallback',
    mode: 'fallback',
    hasImage: true,
  };
}

function inferItemTypeFromText(text) {
  const lower = String(text || '').toLowerCase();
  const types = [
    ['iphone', 'Smartphone'],
    ['samsung', 'Smartphone'],
    ['galaxy', 'Smartphone'],
    ['smartphone', 'Smartphone'],
    ['phone', 'Smartphone'],
    ['headphone', 'Headphones'],
    ['earbud', 'Earbuds'],
    ['airpod', 'Earbuds'],
    ['wallet', 'Wallet'],
    ['laptop', 'Laptop'],
    ['macbook', 'Laptop'],
    ['backpack', 'Backpack'],
    ['bag', 'Bag'],
    ['key', 'Keys'],
    ['watch', 'Watch'],
    ['glasses', 'Glasses'],
    ['bottle', 'Water Bottle'],
    ['flask', 'Water Bottle'],
    ['umbrella', 'Umbrella'],
    ['camera', 'Camera'],
    ['tablet', 'Tablet'],
    ['ipad', 'Tablet'],
  ];
  for (const [needle, label] of types) {
    if (lower.includes(needle)) return label;
  }
  return 'Unknown';
}

module.exports = {
  analyzeImage,
  inferItemTypeFromText,
  validateUploadedImageFile,
  validateAndNormalizeAnalysis,
};
