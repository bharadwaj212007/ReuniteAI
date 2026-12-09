const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const mongoose = require('mongoose');
const config = require('../config/env');
const { getMongoStatus } = require('../config/db');
const User = require('../models/User');
const { LostItem, FoundItem } = require('../models/Item');
const Match = require('../models/Match');
const { Verification, Notification, AgentLog } = require('../models/Workflow');
const { buildDemoSeedData } = require('./seedData');

const DATA_DIR = path.resolve(__dirname, '../../data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

let memoryStore = null;

function hasLocalBackupFile() {
  return fs.existsSync(DB_FILE);
}

function ensureLocalStoreLoaded({ allowSeed = !config.hasMongo } = {}) {
  if (memoryStore) return memoryStore;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      memoryStore = JSON.parse(raw);
      return memoryStore;
    } catch (err) {
      console.warn('[Store] Failed to parse db.json:', err.message);
      if (!allowSeed) throw err;
    }
  }
  if (!allowSeed) {
    const err = new Error(
      'MongoDB Atlas is unavailable and no local JSON backup exists on this server.'
    );
    err.statusCode = 503;
    throw err;
  }
  memoryStore = buildDemoSeedData();
  persistLocalStore();
  return memoryStore;
}

function persistLocalStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(memoryStore, null, 2), 'utf8');
}

function serializeDoc(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  if (obj._id && !obj.id) {
    obj.id = String(obj._id);
  }
  delete obj._id;
  delete obj.__v;
  return obj;
}

const modelMap = {
  users: User,
  lostItems: LostItem,
  foundItems: FoundItem,
  matches: Match,
  verifications: Verification,
  notifications: Notification,
  agentLogs: AgentLog,
};

function matchesLocalPredicate(item, predicateObj = {}) {
  return Object.entries(predicateObj).every(([key, val]) => {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      if (Array.isArray(val.$in)) return val.$in.includes(item[key]);
      if (Array.isArray(val.$nin)) return !val.$nin.includes(item[key]);
      if (Array.isArray(val.$or)) {
        // Not handled at field level
      }
    }
    return item[key] === val;
  });
}

function matchesLocalFilter(item, filter = {}) {
  if (Array.isArray(filter.$or)) {
    const rest = { ...filter };
    delete rest.$or;
    const orPass = filter.$or.some((clause) => matchesLocalPredicate(item, clause));
    return orPass && matchesLocalPredicate(item, rest);
  }
  return matchesLocalPredicate(item, filter);
}

async function getAll(collection, options = {}) {
  const { filter = {}, limit = 0, sort = { createdAt: -1 } } = options;
  if (getMongoStatus()) {
    const Model = modelMap[collection];
    let q = Model.find(filter).sort(sort);
    if (limit > 0) q = q.limit(limit);
    const docs = await q.lean();
    return docs.map(serializeDoc);
  }
  const db = ensureLocalStoreLoaded();
  let list = (db[collection] || []).filter((item) => matchesLocalFilter(item, filter));
  list = [...list].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  if (limit > 0) list = list.slice(0, limit);
  return list;
}

async function findById(collection, id) {
  if (!id) return null;
  if (getMongoStatus()) {
    const Model = modelMap[collection];
    let doc = await Model.findOne({ id }).lean();
    if (!doc && mongoose.Types.ObjectId.isValid(id)) {
      doc = await Model.findById(id).lean().catch(() => null);
    }
    return serializeDoc(doc);
  }
  const db = ensureLocalStoreLoaded();
  return (db[collection] || []).find((item) => item.id === id) || null;
}

async function findOne(collection, predicateObj) {
  if (getMongoStatus()) {
    const Model = modelMap[collection];
    const doc = await Model.findOne(predicateObj).lean();
    return serializeDoc(doc);
  }
  const db = ensureLocalStoreLoaded();
  return (db[collection] || []).find((item) => matchesLocalFilter(item, predicateObj)) || null;
}

async function findWhere(collection, predicateObj, options = {}) {
  return getAll(collection, { ...options, filter: predicateObj });
}

async function count(collection, predicateObj = {}) {
  if (getMongoStatus()) {
    const Model = modelMap[collection];
    return Model.countDocuments(predicateObj);
  }
  const db = ensureLocalStoreLoaded();
  return (db[collection] || []).filter((item) => matchesLocalFilter(item, predicateObj)).length;
}

async function create(collection, data) {
  const now = new Date().toISOString();
  const generatedId = data.id || `${collection.slice(0, 4)}-${uuidv4().slice(0, 8)}`;

  if (getMongoStatus()) {
    const Model = modelMap[collection];
    const created = await Model.create({
      ...data,
      id: generatedId,
    });
    return serializeDoc(created);
  }
  const db = ensureLocalStoreLoaded();
  const record = {
    ...data,
    id: generatedId,
    createdAt: data.createdAt || now,
    updatedAt: now,
  };
  db[collection] = db[collection] || [];
  db[collection].unshift(record);
  persistLocalStore();
  return record;
}

async function updateById(collection, id, updates) {
  const now = new Date().toISOString();
  if (getMongoStatus()) {
    const Model = modelMap[collection];
    let updated = await Model.findOneAndUpdate(
      { id },
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();
    if (!updated && mongoose.Types.ObjectId.isValid(id)) {
      updated = await Model.findByIdAndUpdate(
        id,
        { $set: updates },
        { new: true, runValidators: true }
      )
        .lean()
        .catch(() => null);
    }
    return serializeDoc(updated);
  }
  const db = ensureLocalStoreLoaded();
  const list = db[collection] || [];
  const idx = list.findIndex((item) => item.id === id);
  if (idx === -1) return null;
  list[idx] = { ...list[idx], ...updates, updatedAt: now };
  persistLocalStore();
  return list[idx];
}

async function updateWhere(collection, predicateObj, updates) {
  const now = new Date().toISOString();
  if (getMongoStatus()) {
    const Model = modelMap[collection];
    const res = await Model.updateMany(predicateObj, { $set: updates });
    return res.modifiedCount || 0;
  }
  const db = ensureLocalStoreLoaded();
  const list = db[collection] || [];
  let modified = 0;
  for (let i = 0; i < list.length; i += 1) {
    if (matchesLocalFilter(list[i], predicateObj)) {
      list[i] = { ...list[i], ...updates, updatedAt: now };
      modified += 1;
    }
  }
  if (modified > 0) persistLocalStore();
  return modified;
}

async function deleteById(collection, id) {
  if (getMongoStatus()) {
    const Model = modelMap[collection];
    let res = await Model.findOneAndDelete({ id });
    if (!res && mongoose.Types.ObjectId.isValid(id)) {
      res = await Model.findByIdAndDelete(id).catch(() => null);
    }
    return Boolean(res);
  }
  const db = ensureLocalStoreLoaded();
  const list = db[collection] || [];
  const next = list.filter((item) => item.id !== id);
  if (next.length === list.length) return false;
  db[collection] = next;
  persistLocalStore();
  return true;
}

module.exports = {
  DB_FILE,
  hasLocalBackupFile,
  ensureLocalStoreLoaded,
  getAll,
  findById,
  findOne,
  findWhere,
  count,
  create,
  updateById,
  updateWhere,
  deleteById,
  serializeDoc,
};
