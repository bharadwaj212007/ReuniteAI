const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const config = require('../config/env');

async function hashPassword(password) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

async function comparePassword(password, hash) {
  return bcrypt.compare(password, hash);
}

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

function verifyToken(token) {
  return jwt.verify(token, config.jwtSecret);
}

/**
 * Normalize an answer for comparison (lowercase, trim, collapse spaces, strip basic punctuation)
 * and hash with SHA-256 + app secret so plaintext private answers are never stored or logged.
 */
function normalizeAnswer(answer) {
  return String(answer || '')
    .toLowerCase()
    .trim()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ');
}

function hashVerificationAnswer(answer) {
  const normalized = normalizeAnswer(answer);
  return crypto
    .createHmac('sha256', config.jwtSecret)
    .update(normalized)
    .digest('hex');
}

function compareVerificationAnswer(submittedAnswer, storedHash) {
  const candidateHash = hashVerificationAnswer(submittedAnswer);
  if (candidateHash.length !== storedHash.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(candidateHash, 'utf8'),
    Buffer.from(storedHash, 'utf8')
  );
}

module.exports = {
  hashPassword,
  comparePassword,
  signToken,
  verifyToken,
  normalizeAnswer,
  hashVerificationAnswer,
  compareVerificationAnswer,
};
