const dns = require('dns');
const mongoose = require('mongoose');
const config = require('./env');

const dbState = {
  connected: false,
  mode: 'local-json-store',
  dbName: null,
  lastError: null,
};

function sanitizeDbError(err) {
  const msg = String(err?.message || 'Database connection error');
  return msg
    .replace(/mongodb(\+srv)?:\/\/[^\s@]+@/gi, 'mongodb$1://[REDACTED]@')
    .slice(0, 200);
}

async function connectDB() {
  if (!config.hasMongo) {
    console.log('[DB] MONGODB_URI not configured. Running in local JSON data store mode.');
    dbState.connected = false;
    dbState.mode = 'local-json-store';
    dbState.dbName = null;
    dbState.lastError = null;
    return false;
  }

  try {
    if (config.mongoUri.startsWith('mongodb+srv://')) {
      const currentServers = dns.getServers();
      const onlyLoopback =
        currentServers.length > 0 &&
        currentServers.every((s) => s === '127.0.0.1' || s === '::1');
      if (onlyLoopback) {
        dns.setServers(['8.8.8.8', '1.1.1.1']);
        console.log('[DB] Node DNS defaulted to loopback; using public DNS for MongoDB SRV lookup.');
      }
    }
    await mongoose.connect(config.mongoUri, {
      serverSelectionTimeoutMS: 8000,
    });
    dbState.connected = true;
    dbState.mode = 'mongodb';
    dbState.dbName = mongoose.connection.name || null;
    dbState.lastError = null;
    console.log(`[DB] Connected to MongoDB Atlas successfully (db: ${dbState.dbName || 'default'}).`);
    return true;
  } catch (err) {
    const safeMsg = sanitizeDbError(err);
    console.error('[DB] MongoDB Atlas connection failed:', safeMsg);
    dbState.connected = false;
    dbState.mode = 'mongodb-unavailable';
    dbState.dbName = null;
    dbState.lastError = safeMsg;
    return false;
  }
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  dbState.connected = false;
}

function getMongoStatus() {
  return dbState.connected && mongoose.connection.readyState === 1;
}

function getDbState() {
  return {
    connected: getMongoStatus(),
    mode: getMongoStatus() ? 'mongodb' : dbState.mode,
    dbName: getMongoStatus() ? dbState.dbName : null,
    lastError: getMongoStatus() ? null : dbState.lastError,
  };
}

module.exports = { connectDB, disconnectDB, getMongoStatus, getDbState, sanitizeDbError };
