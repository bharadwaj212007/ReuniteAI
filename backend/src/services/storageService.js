const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v2: cloudinary } = require('cloudinary');
const config = require('../config/env');

const UPLOADS_DIR = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

if (config.hasCloudinary) {
  cloudinary.config({
    cloud_name: config.cloudinary.cloudName,
    api_key: config.cloudinary.apiKey,
    api_secret: config.cloudinary.apiSecret,
  });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_IMAGE_EXTENSIONS.has(ext) ? ext : '.jpg';
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_IMAGE_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const validMime = ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype);
    const validExt = !ext || ALLOWED_IMAGE_EXTENSIONS.has(ext);

    if (!validMime || !validExt) {
      const err = new Error('Invalid image file type. Only JPEG, PNG, and WebP images are allowed.');
      err.statusCode = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

async function storeUploadedImage(file) {
  if (!file) return { imageUrl: '', storageMode: 'none', localPath: null };

  if (config.hasCloudinary) {
    try {
      const result = await cloudinary.uploader.upload(file.path, {
        folder: 'reunite-ai',
      });
      return {
        imageUrl: result.secure_url,
        storageMode: 'cloudinary',
        localPath: file.path,
      };
    } catch (err) {
      console.warn('[Storage] Cloudinary upload failed, falling back to local:', err.message);
    }
  }

  return {
    imageUrl: `/uploads/${file.filename}`,
    storageMode: 'local',
    localPath: file.path,
  };
}

module.exports = {
  upload,
  storeUploadedImage,
  UPLOADS_DIR,
  MAX_IMAGE_SIZE_BYTES,
  ALLOWED_IMAGE_MIME_TYPES,
};
