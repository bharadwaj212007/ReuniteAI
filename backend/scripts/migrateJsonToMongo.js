const fs = require('fs');
const path = require('path');
const config = require('../src/config/env');
const { connectDB, disconnectDB, sanitizeDbError } = require('../src/config/db');
const User = require('../src/models/User');
const { LostItem, FoundItem } = require('../src/models/Item');
const Match = require('../src/models/Match');
const { Verification, Notification, AgentLog } = require('../src/models/Workflow');

const DB_FILE = path.resolve(__dirname, '../data/db.json');

function validateRecord(collection, doc) {
  if (!doc || typeof doc !== 'object') return 'Record is not an object';
  if (!doc.id || typeof doc.id !== 'string') return 'Missing string id';

  switch (collection) {
    case 'users':
      if (!doc.email || !doc.name || !doc.passwordHash) return 'Missing email, name, or passwordHash';
      break;
    case 'lostItems':
    case 'foundItems':
      if (!doc.userId || !doc.title || !doc.category || !doc.description || !doc.dateTime || !doc.location?.address) {
        return 'Missing required item fields';
      }
      break;
    case 'matches':
      if (!doc.lostItemId || !doc.foundItemId || typeof doc.totalScore !== 'number') {
        return 'Missing match item IDs or totalScore';
      }
      break;
    case 'verifications':
      if (!doc.matchId || !doc.claimantUserId || !doc.ownerUserId) {
        return 'Missing verification matchId/userIds';
      }
      break;
    case 'notifications':
      if (!doc.userId || !doc.type || !doc.title || !doc.message) {
        return 'Missing notification fields';
      }
      break;
    case 'agentLogs':
      if (!doc.agentName || !doc.status || !doc.taskPerformed || !doc.executionResult) {
        return 'Missing agentLog fields';
      }
      break;
    default:
      return `Unknown collection: ${collection}`;
  }
  return null;
}

function normalizeDates(doc) {
  const copy = { ...doc };
  if (copy.createdAt) copy.createdAt = new Date(copy.createdAt);
  if (copy.updatedAt) copy.updatedAt = new Date(copy.updatedAt);
  if (copy.dateTime) copy.dateTime = new Date(copy.dateTime);
  if (copy.submittedAt) copy.submittedAt = new Date(copy.submittedAt);
  return copy;
}

async function migrateCollection(name, Model, records, uniqueLookupFn) {
  const beforeCount = await Model.countDocuments();
  let migrated = 0;
  const failures = [];

  for (const raw of records) {
    const validationErr = validateRecord(name, raw);
    if (validationErr) {
      failures.push({ id: raw?.id || 'unknown', reason: validationErr });
      continue;
    }

    try {
      const normalized = normalizeDates(raw);
      const filter = await uniqueLookupFn(Model, normalized);
      await Model.findOneAndUpdate(
        filter,
        { $set: normalized },
        { upsert: true, new: true, runValidators: true, timestamps: false }
      );
      migrated += 1;
    } catch (err) {
      failures.push({
        id: raw.id,
        reason: sanitizeDbError(err),
      });
    }
  }

  const afterCount = await Model.countDocuments();
  return {
    collection: name,
    jsonCount: records.length,
    beforeCount,
    migratedOrUpserted: migrated,
    afterCount,
    failures,
  };
}

async function runMigration() {
  if (!config.hasMongo) {
    console.error('[Migration] MONGODB_URI is not set in backend/.env. Aborting without changes.');
    process.exit(1);
  }
  if (!fs.existsSync(DB_FILE)) {
    console.error('[Migration] Local JSON file not found at backend/data/db.json.');
    process.exit(1);
  }

  const jsonData = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  const connected = await connectDB();
  if (!connected) {
    console.error('[Migration] Could not connect to MongoDB Atlas. Check MONGODB_URI and IP access.');
    process.exit(1);
  }

  try {
    const specs = [
      {
        name: 'users',
        Model: User,
        records: jsonData.users || [],
        lookup: async (M, doc) => {
          const byEmail = await M.findOne({ email: String(doc.email).toLowerCase().trim() }).lean();
          return byEmail ? { _id: byEmail._id } : { id: doc.id };
        },
      },
      {
        name: 'lostItems',
        Model: LostItem,
        records: (jsonData.lostItems || []).map((i) => ({ ...i, type: 'lost' })),
        lookup: async (_M, doc) => ({ id: doc.id }),
      },
      {
        name: 'foundItems',
        Model: FoundItem,
        records: (jsonData.foundItems || []).map((i) => ({ ...i, type: 'found' })),
        lookup: async (_M, doc) => ({ id: doc.id }),
      },
      {
        name: 'matches',
        Model: Match,
        records: jsonData.matches || [],
        lookup: async (M, doc) => {
          const byPair = await M.findOne({
            lostItemId: doc.lostItemId,
            foundItemId: doc.foundItemId,
          }).lean();
          return byPair ? { _id: byPair._id } : { id: doc.id };
        },
      },
      {
        name: 'verifications',
        Model: Verification,
        records: jsonData.verifications || [],
        lookup: async (_M, doc) => ({ id: doc.id }),
      },
      {
        name: 'notifications',
        Model: Notification,
        records: jsonData.notifications || [],
        lookup: async (_M, doc) => ({ id: doc.id }),
      },
      {
        name: 'agentLogs',
        Model: AgentLog,
        records: jsonData.agentLogs || [],
        lookup: async (_M, doc) => ({ id: doc.id }),
      },
    ];

    const summary = [];
    for (const spec of specs) {
      const res = await migrateCollection(spec.name, spec.Model, spec.records, spec.lookup);
      summary.push(res);
    }

    console.log('\n=== ReuniteAI JSON -> MongoDB Atlas Migration Summary ===');
    let totalFailures = 0;
    for (const s of summary) {
      totalFailures += s.failures.length;
      console.log(
        `- ${s.collection}: JSON=${s.jsonCount}, MongoBefore=${s.beforeCount}, Upserted=${s.migratedOrUpserted}, MongoAfter=${s.afterCount}, Failed=${s.failures.length}`
      );
      if (s.failures.length > 0) {
        console.error(`  Failures in ${s.collection}:`, s.failures);
      }
    }
    console.log('Original backup intact at backend/data/db.json:', fs.existsSync(DB_FILE));

    if (totalFailures > 0) {
      process.exitCode = 1;
    }
  } finally {
    await disconnectDB();
  }
}

runMigration();
