const { GoogleGenAI, Type } = require('@google/genai');
const config = require('../config/env');
const { inferItemTypeFromText } = require('./imageAnalysisAgent');

const GEMINI_TIMEOUT_MS = 15000;
let genAiClient = null;
function getGenAiClient() {
  if (!config.hasGemini) return null;
  if (!genAiClient) {
    genAiClient = new GoogleGenAI({ apiKey: config.geminiApiKey });
  }
  return genAiClient;
}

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

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'near', 'close', 'lost',
  'found', 'left', 'have', 'has', 'was', 'were', 'are', 'but', 'not', 'you',
  'your', 'my', 'our', 'their', 'his', 'her', 'its', 'into', 'onto', 'over',
  'under', 'around', 'inside', 'outside', 'item', 'report', 'please', 'help',
  'very', 'small', 'large', 'some', 'there', 'picked', 'dropped', 'containing',
  'colored', 'colour', 'color',
]);

const KNOWN_COLORS = [
  'black', 'dark', 'charcoal', 'midnight', 'white', 'silver', 'grey', 'gray',
  'gold', 'rose gold', 'blue', 'navy', 'red', 'green', 'yellow', 'orange',
  'purple', 'pink', 'brown', 'beige', 'tan', 'clear', 'transparent',
];

const COLOR_FAMILIES = {
  black: 'black',
  dark: 'black',
  'dark-colored': 'black',
  charcoal: 'black',
  midnight: 'black',
  obsidian: 'black',
  phantom: 'black',
  grey: 'grey',
  gray: 'grey',
  silver: 'silver',
  white: 'white',
  blue: 'blue',
  navy: 'blue',
  brown: 'brown',
  tan: 'brown',
  beige: 'brown',
  red: 'red',
  crimson: 'red',
  green: 'green',
  clear: 'clear',
  transparent: 'clear',
};

const KNOWN_BRANDS = [
  'Apple', 'Samsung', 'Sony', 'Google', 'Dell', 'HP', 'Lenovo', 'Asus',
  'Microsoft', 'Bose', 'JBL', 'Fossil', 'Coach', 'Nike', 'Adidas',
  'Hydro Flask', 'Yeti', 'Ray-Ban', 'Oakley', 'North Face', 'Patagonia',
  'Jansport', 'Samsonite', 'Logitech', 'Anker', 'Casio', 'Seiko', 'Garmin',
  'Spigen', 'OtterBox',
];

const SYNONYM_GROUPS = [
  ['phone', 'smartphone', 'mobile', 'cellphone', 'iphone', 'android', 'galaxy', 'pixel', 'handset'],
  ['headphones', 'headset', 'earphones', 'earbuds', 'airpods', 'cans', 'audio'],
  ['wallet', 'billfold', 'cardholder', 'purse', 'clutch'],
  ['laptop', 'notebook', 'macbook', 'ultrabook', 'computer'],
  ['backpack', 'bag', 'rucksack', 'knapsack', 'daypack', 'tote'],
  ['keys', 'keychain', 'keyfob', 'fob', 'keyring'],
  ['glasses', 'eyeglasses', 'sunglasses', 'spectacles', 'shades'],
  ['bottle', 'flask', 'thermos', 'tumbler', 'hydro'],
  ['watch', 'smartwatch', 'timepiece'],
  ['scratch', 'scratched', 'scratches', 'crack', 'cracked', 'shattered', 'chipped', 'broken', 'scuffed', 'scuff', 'dent', 'dented', 'damage', 'damaged'],
  ['back', 'rear', 'underside'],
  ['camera', 'lens'],
  ['college', 'campus', 'university'],
  ['library', 'hall', 'union', 'plaza', 'station', 'cafeteria', 'cafe', 'bench', 'fountain'],
];

// Map any synonym token to a canonical concept key so different wordings align cleanly
const CANONICAL_MAP = (() => {
  const map = new Map();
  const groupKeys = [
    'concept:smartphone',
    'concept:headphones',
    'concept:wallet',
    'concept:laptop',
    'concept:backpack',
    'concept:keys',
    'concept:glasses',
    'concept:bottle',
    'concept:watch',
    'concept:damage',
    'concept:rear',
    'concept:camera',
    'concept:campus',
    'concept:landmark',
  ];
  SYNONYM_GROUPS.forEach((group, idx) => {
    const key = groupKeys[idx] || `concept:group_${idx}`;
    group.forEach((word) => map.set(word, key));
  });
  Object.entries(COLOR_FAMILIES).forEach(([colorWord, family]) => {
    map.set(colorWord, `color:${family}`);
  });
  return map;
})();

const LOCATION_CUE_PATTERNS = [
  /(?:near|at|by|outside|inside|in|beside|around|close to)\s+(?:the\s+)?([a-z0-9\s-]{3,35})/gi,
];

const DAMAGE_REGEX =
  /\b(scratch(?:ed|es)?|crack(?:ed|s)?|dent(?:ed|s)?|scuff(?:ed|s)?|chip(?:ped)?|broken|shattered|damage(?:d)?|torn|worn)\b([^.,;]*)/gi;

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/dark-colored/g, 'dark')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(text) {
  return normalizeText(text)
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

function expandSynonyms(tokens) {
  const expanded = new Set();
  for (const token of tokens) {
    const norm = token.toLowerCase();
    for (const group of SYNONYM_GROUPS) {
      if (group.includes(norm)) {
        group.forEach((word) => expanded.add(word));
      }
    }
    if (COLOR_FAMILIES[norm]) {
      Object.entries(COLOR_FAMILIES)
        .filter(([, fam]) => fam === COLOR_FAMILIES[norm])
        .forEach(([word]) => expanded.add(word));
    }
  }
  return Array.from(expanded);
}

function canonicalizeTokens(tokens) {
  return tokens.map((t) => CANONICAL_MAP.get(t.toLowerCase()) || t.toLowerCase());
}

function extractLocationReferences(text) {
  const refs = new Set();
  const str = String(text || '');
  for (const pattern of LOCATION_CUE_PATTERNS) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(str)) !== null) {
      const phrase = match[1].trim().replace(/[.,;!?]+$/, '');
      if (phrase && phrase.length >= 3) {
        refs.add(phrase.toLowerCase());
      }
    }
  }
  return Array.from(refs).slice(0, 6);
}

function extractDamagePhrases(text) {
  const phrases = new Set();
  const str = String(text || '');
  DAMAGE_REGEX.lastIndex = 0;
  let match;
  while ((match = DAMAGE_REGEX.exec(str)) !== null) {
    const full = `${match[1]}${match[2] || ''}`.trim().toLowerCase();
    if (full) phrases.add(full.slice(0, 60));
  }
  return Array.from(phrases).slice(0, 6);
}

function normalizeColorList(colors = []) {
  return Array.from(
    new Set(
      colors
        .map((c) => String(c || '').toLowerCase().trim())
        .filter((c) => c && c !== 'unknown')
    )
  );
}

function getColorFamilies(colors = []) {
  return Array.from(
    new Set(
      normalizeColorList(colors).map((c) => COLOR_FAMILIES[c] || c)
    )
  );
}

function parseJsonSafe(text) {
  const cleaned = String(text || '')
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  return JSON.parse(cleaned);
}

function normalizeStringArray(val, maxItems = 12) {
  if (!Array.isArray(val)) return [];
  return Array.from(
    new Set(
      val
        .map((v) => (typeof v === 'string' ? v.toLowerCase().trim() : ''))
        .filter(Boolean)
    )
  ).slice(0, maxItems);
}

function validateAndNormalizeDescription(parsed, defaults = {}) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Gemini description response was not a JSON object.');
  }

  const rawType = typeof parsed.itemType === 'string' ? parsed.itemType.trim().toLowerCase() : '';
  const itemType = rawType || inferItemTypeFromText(defaults.combinedText || '').toLowerCase() || 'unknown';
  const category =
    typeof parsed.category === 'string' && parsed.category.trim()
      ? parsed.category.trim()
      : defaults.category || 'Other';
  const brand =
    typeof parsed.brand === 'string' && parsed.brand.trim()
      ? parsed.brand.trim()
      : defaults.brand || 'Unknown';

  return {
    itemType,
    category,
    brand,
    colors: normalizeColorList(parsed.colors),
    locationReferences: normalizeStringArray(parsed.locationReferences, 6),
    distinctiveFeatures: normalizeStringArray(parsed.distinctiveFeatures, 10),
    damageOrScratches: normalizeStringArray(parsed.damageOrScratches, 8),
    keywords: normalizeStringArray(parsed.keywords, 18),
    synonyms: normalizeStringArray(parsed.synonyms, 15),
  };
}

/**
 * Description Understanding Agent
 * Extracts structured semantics from natural-language descriptions via Gemini or deterministic fallback.
 */
async function analyzeDescription({
  title = '',
  description = '',
  category = '',
  color = '',
  brand = '',
  distinctiveFeatures = [],
  clientOverride = null,
}) {
  const startedAt = Date.now();
  const safeFeatures = Array.isArray(distinctiveFeatures) ? distinctiveFeatures : [];
  const combinedText = `${title} ${description} ${color} ${brand} ${safeFeatures.join(' ')}`.trim();

  if (!combinedText) {
    return {
      mode: 'fallback',
      analysisMode: 'demo-fallback',
      itemType: 'unknown',
      category: category || 'Other',
      brand: 'Unknown',
      colors: [],
      locationReferences: [],
      distinctiveFeatures: [],
      damageOrScratches: [],
      keywords: [],
      synonyms: [],
      durationMs: Date.now() - startedAt,
    };
  }

  const client = clientOverride || getGenAiClient();

  if (client) {
    try {
      const prompt = `You are a lost-and-found natural-language description understanding agent.
Extract structured matching metadata from this report.
Return ONLY valid JSON:
- itemType: normalized lowercase object type (e.g., "smartphone", "wallet", "water bottle", or "unknown")
- category: item category (e.g., "Electronics", "Wallet & IDs", "Accessories", "Other")
- brand: brand name if stated, else "Unknown"
- colors: lowercase color words mentioned
- locationReferences: lowercase landmark/place phrases mentioned in text (empty array if none)
- distinctiveFeatures: lowercase identifying traits mentioned
- damageOrScratches: lowercase damage, cracks, or scratch phrases mentioned
- keywords: up to 15 important lowercase search keywords
- synonyms: up to 12 related terms/synonyms to help match varied user wording

Report:
Title: ${title}
Category: ${category}
Color: ${color}
Brand: ${brand}
Distinctive Features: ${safeFeatures.join(', ')}
Description: ${description}`;

      const result = await withTimeout(
        client.models.generateContent({
          model: config.geminiModel,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                itemType: { type: Type.STRING },
                category: { type: Type.STRING },
                brand: { type: Type.STRING },
                colors: { type: Type.ARRAY, items: { type: Type.STRING } },
                locationReferences: { type: Type.ARRAY, items: { type: Type.STRING } },
                distinctiveFeatures: { type: Type.ARRAY, items: { type: Type.STRING } },
                damageOrScratches: { type: Type.ARRAY, items: { type: Type.STRING } },
                keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                synonyms: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: [
                'itemType',
                'category',
                'brand',
                'colors',
                'locationReferences',
                'distinctiveFeatures',
                'damageOrScratches',
                'keywords',
                'synonyms',
              ],
            },
          },
        }),
        GEMINI_TIMEOUT_MS,
        'Gemini description analysis'
      );

      const parsed = parseJsonSafe(result?.text);
      const validated = validateAndNormalizeDescription(parsed, {
        combinedText,
        category,
        brand,
      });

      return {
        ...validated,
        mode: 'gemini',
        analysisMode: 'gemini',
        durationMs: Date.now() - startedAt,
      };
    } catch (err) {
      console.warn('[descriptionAgent] Gemini error, falling back:', sanitizeLogError(err));
      const fallback = buildFallbackDescriptionAnalysis({
        title,
        description,
        category,
        color,
        brand,
        distinctiveFeatures: safeFeatures,
      });
      return {
        ...fallback,
        fallbackReason: 'Gemini description analysis unavailable; deterministic fallback used.',
        durationMs: Date.now() - startedAt,
      };
    }
  }

  return {
    ...buildFallbackDescriptionAnalysis({
      title,
      description,
      category,
      color,
      brand,
      distinctiveFeatures: safeFeatures,
    }),
    durationMs: Date.now() - startedAt,
  };
}

function buildFallbackDescriptionAnalysis({
  title = '',
  description = '',
  category = '',
  color = '',
  brand = '',
  distinctiveFeatures = [],
}) {
  const combined = `${title} ${description} ${color} ${brand} ${distinctiveFeatures.join(' ')}`.trim();
  const normalized = normalizeText(combined);

  const tokens = tokenize(combined);
  const uniqueKeywords = Array.from(new Set(tokens)).slice(0, 18);

  const detectedColors = new Set();
  if (color && color.toLowerCase() !== 'unknown') {
    color
      .split(',')
      .map((c) => c.trim().toLowerCase())
      .filter(Boolean)
      .forEach((c) => detectedColors.add(c));
  }
  for (const c of KNOWN_COLORS) {
    if (new RegExp(`\\b${c}\\b`, 'i').test(normalized)) {
      detectedColors.add(c);
    }
  }

  let detectedBrand = brand && brand.toLowerCase() !== 'unknown' ? brand : 'Unknown';
  if (detectedBrand === 'Unknown') {
    for (const b of KNOWN_BRANDS) {
      if (normalized.includes(b.toLowerCase())) {
        detectedBrand = b;
        break;
      }
    }
  }

  const rawType = inferItemTypeFromText(`${title} ${description}`).toLowerCase();
  const itemType = rawType === 'unknown' && normalized.includes('mobile') ? 'smartphone' : rawType;

  const locationReferences = extractLocationReferences(`${title} ${description}`);
  const damageOrScratches = extractDamagePhrases(`${title} ${description} ${distinctiveFeatures.join(' ')}`);
  const synonyms = expandSynonyms([...uniqueKeywords, itemType, ...Array.from(detectedColors)]);

  return {
    mode: 'fallback',
    analysisMode: 'demo-fallback',
    itemType,
    category: category || 'Other',
    brand: detectedBrand,
    colors: Array.from(detectedColors),
    locationReferences,
    distinctiveFeatures: distinctiveFeatures.map((f) => String(f).toLowerCase().trim()).filter(Boolean),
    damageOrScratches,
    keywords: uniqueKeywords,
    synonyms,
  };
}

/**
 * Compute transparent TF-IDF Cosine Similarity over canonicalized term lists (0..1).
 * Not embedding-based semantic similarity; uses deterministic TF-IDF + synonym canonicalization.
 */
function computeTfIdfCosine(tokensA = [], tokensB = []) {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const vocab = Array.from(new Set([...tokensA, ...tokensB]));
  const docs = [tokensA, tokensB];

  const tf = (doc, term) => {
    let count = 0;
    for (const w of doc) if (w === term) count += 1;
    return count / doc.length;
  };

  // Smoothed IDF across the 2-document pair + slight boost for rare non-concept exact terms
  const idf = (term) => {
    let df = 0;
    if (docs[0].includes(term)) df += 1;
    if (docs[1].includes(term)) df += 1;
    return Math.log((2 + 1) / (df + 1)) + 1;
  };

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const term of vocab) {
    const wA = tf(tokensA, term) * idf(term);
    const wB = tf(tokensB, term) * idf(term);
    dot += wA * wB;
    normA += wA * wA;
    normB += wB * wB;
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function jaccard(arrA = [], arrB = []) {
  const setA = new Set(arrA.map((s) => String(s).toLowerCase().trim()).filter(Boolean));
  const setB = new Set(arrB.map((s) => String(s).toLowerCase().trim()).filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const x of setA) if (setB.has(x)) inter += 1;
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : inter / union;
}

/**
 * Compare two analyzed descriptions cleanly without double-counting brand/color inside TF-IDF.
 * Returns normalized score 0..1 and transparent breakdown reasons.
 */
function calculateDescriptionSimilarity(analysisA, analysisB) {
  const a = analysisA || {};
  const b = analysisB || {};

  const hasTextA = (a.keywords || []).length > 0 || (a.itemType && a.itemType !== 'unknown');
  const hasTextB = (b.keywords || []).length > 0 || (b.itemType && b.itemType !== 'unknown');

  if (!hasTextA || !hasTextB) {
    return {
      scoreRatio: 0,
      matchedConcepts: [],
      reasons: ['Insufficient description data on one or both items.'],
    };
  }

  // Exclude explicit brand and color tokens from TF-IDF bag to avoid double-counting them
  const brandColorStopA = new Set([
    (a.brand || '').toLowerCase(),
    ...(a.colors || []).map((c) => c.toLowerCase()),
  ]);
  const brandColorStopB = new Set([
    (b.brand || '').toLowerCase(),
    ...(b.colors || []).map((c) => c.toLowerCase()),
  ]);

  const cleanTokensA = (a.keywords || []).filter((t) => !brandColorStopA.has(t));
  const cleanTokensB = (b.keywords || []).filter((t) => !brandColorStopB.has(t));

  const canonicalA = canonicalizeTokens([
    ...cleanTokensA,
    ...tokenize((a.damageOrScratches || []).join(' ')),
    ...tokenize((a.distinctiveFeatures || []).join(' ')),
  ]);
  const canonicalB = canonicalizeTokens([
    ...cleanTokensB,
    ...tokenize((b.damageOrScratches || []).join(' ')),
    ...tokenize((b.distinctiveFeatures || []).join(' ')),
  ]);

  const tfidfCosine = computeTfIdfCosine(canonicalA, canonicalB);

  // Item type match (0.20 weight)
  const typeA = (a.itemType || 'unknown').toLowerCase();
  const typeB = (b.itemType || 'unknown').toLowerCase();
  const canonTypeA = CANONICAL_MAP.get(typeA) || typeA;
  const canonTypeB = CANONICAL_MAP.get(typeB) || typeB;
  const itemTypeMatch =
    typeA !== 'unknown' && typeB !== 'unknown' && canonTypeA === canonTypeB ? 1 : 0;

  // Brand match (0.18 weight)
  const brandA = (a.brand || 'unknown').toLowerCase();
  const brandB = (b.brand || 'unknown').toLowerCase();
  const brandMatch =
    brandA !== 'unknown' && brandB !== 'unknown' && brandA === brandB ? 1 : 0;

  // Color family match (0.14 weight) — e.g. "dark" matches "black"
  const colorFamA = getColorFamilies(a.colors || []);
  const colorFamB = getColorFamilies(b.colors || []);
  const colorMatch = jaccard(colorFamA, colorFamB);

  // Feature + damage overlap (0.18 weight) — location cues excluded here to avoid double-counting with locationTimeAgent
  const cuesA = canonicalizeTokens([
    ...tokenize((a.distinctiveFeatures || []).join(' ')),
    ...tokenize((a.damageOrScratches || []).join(' ')),
  ]);
  const cuesB = canonicalizeTokens([
    ...tokenize((b.distinctiveFeatures || []).join(' ')),
    ...tokenize((b.damageOrScratches || []).join(' ')),
  ]);
  const cueOverlap = computeTfIdfCosine(cuesA, cuesB);

  // Combined weighted similarity (0..1)
  const scoreRatio = Math.min(
    1,
    tfidfCosine * 0.34 +
      itemTypeMatch * 0.2 +
      brandMatch * 0.18 +
      colorMatch * 0.14 +
      cueOverlap * 0.14
  );

  const matchedConcepts = Array.from(
    new Set(canonicalA.filter((c) => canonicalB.includes(c)))
  ).slice(0, 8);

  const reasons = [];
  if (itemTypeMatch) reasons.push(`Same item type (${a.itemType})`);
  if (brandMatch) reasons.push(`Same brand (${a.brand})`);
  if (colorMatch > 0) reasons.push(`Matching color family (${colorFamA.join(', ')})`);
  if (cueOverlap > 0.2) reasons.push('Matching damage / feature cues');
  if (tfidfCosine > 0.2) {
    reasons.push(`TF-IDF normalized token similarity ${(tfidfCosine * 100).toFixed(0)}%`);
  }

  return {
    scoreRatio: Math.round(scoreRatio * 1000) / 1000,
    tfidfCosine: Math.round(tfidfCosine * 1000) / 1000,
    matchedConcepts,
    reasons:
      reasons.length > 0
        ? reasons
        : ['Low semantic/keyword overlap between descriptions.'],
  };
}

module.exports = {
  analyzeDescription,
  buildFallbackDescriptionAnalysis,
  calculateDescriptionSimilarity,
  validateAndNormalizeDescription,
  computeTfIdfCosine,
  canonicalizeTokens,
  tokenize,
  expandSynonyms,
};
