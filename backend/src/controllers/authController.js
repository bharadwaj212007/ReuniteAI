const store = require('../services/storeService');
const { hashPassword, comparePassword, signToken } = require('../utils/authUtils');

function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

async function register(req, res, next) {
  try {
    const { name, email, password, phone } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const existing = await store.findOne('users', { email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await hashPassword(password);
    const created = await store.create('users', {
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'user',
      phone: phone ? String(phone).trim() : '',
      isDemo: false,
    });

    const token = signToken(created);
    return res.status(201).json({
      token,
      user: sanitizeUser(created),
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const user = await store.findOne('users', { email: normalizedEmail });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const valid = await comparePassword(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signToken(user);
    return res.json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

async function getMe(req, res, next) {
  try {
    const user = await store.findById('users', req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }
    return res.json({ user: sanitizeUser(user) });
  } catch (err) {
    return next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const { name, phone } = req.body;
    const updates = {};
    if (name && String(name).trim()) updates.name = String(name).trim();
    if (typeof phone === 'string') updates.phone = phone.trim();

    const updated = await store.updateById('users', req.user.id, updates);
    if (!updated) {
      return res.status(404).json({ error: 'User not found.' });
    }
    return res.json({ user: sanitizeUser(updated) });
  } catch (err) {
    return next(err);
  }
}

module.exports = { register, login, getMe, updateProfile };
