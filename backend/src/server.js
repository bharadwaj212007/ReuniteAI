const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { Server } = require('socket.io');

const config = require('./config/env');
const { connectDB, getMongoStatus, getDbState } = require('./config/db');
const { ensureLocalStoreLoaded, hasLocalBackupFile } = require('./services/storeService');
const { UPLOADS_DIR } = require('./services/storageService');
const { setSocketIo } = require('./agents/notificationRecoveryAgent');
const { verifyToken } = require('./utils/authUtils');

const authRoutes = require('./routes/authRoutes');
const itemRoutes = require('./routes/itemRoutes');
const matchRoutes = require('./routes/matchRoutes');
const systemRoutes = require('./routes/systemRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);

const corsOptions = {
  origin: (origin, callback) => {
    // Allow requests without Origin header (curl, Render health checks, server-to-server)
    if (!origin) return callback(null, true);
    const normalizedOrigin = origin.replace(/\/+$/, '');
    if (config.allowedOrigins.includes(normalizedOrigin)) {
      return callback(null, true);
    }
    const err = new Error('CORS origin not allowed');
    err.statusCode = 403;
    return callback(err);
  },
  credentials: true,
};

const io = new Server(server, {
  cors: {
    origin: config.allowedOrigins,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
  },
});

io.on('connection', (socket) => {
  const token = socket.handshake?.auth?.token;
  if (token) {
    try {
      const user = verifyToken(token);
      socket.join(`user:${user.id}`);
    } catch {
      // Guest socket connection
    }
  }
});

setSocketIo(io);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(cors(corsOptions));
app.use(express.json({ limit: '4mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/uploads', express.static(UPLOADS_DIR));

app.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'ReuniteAI Backend API',
    health: '/api/health',
  });
});

app.get('/api/health', (_req, res) => {
  const dbState = getDbState();
  res.json({
    status: 'ok',
    service: 'ReuniteAI Backend',
    databaseMode: dbState.mode,
    databaseConnected: dbState.connected,
    databaseName: dbState.dbName,
    databaseError: dbState.lastError,
    geminiMode: config.hasGemini ? 'live-gemini' : 'demo-fallback',
    cloudinaryMode: config.hasCloudinary ? 'cloudinary' : 'local-uploads',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api', itemRoutes);
app.use('/api', matchRoutes);
app.use('/api', systemRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

async function startServer() {
  const mongoOk = await connectDB();
  if (!mongoOk) {
    if (config.hasMongo) {
      if (hasLocalBackupFile()) {
        ensureLocalStoreLoaded({ allowSeed: false });
        console.warn('[Store] Atlas unavailable; using existing local JSON backup store.');
      } else {
        console.error('[Store] Atlas unavailable and no local JSON backup exists.');
      }
    } else {
      ensureLocalStoreLoaded({ allowSeed: true });
      console.log('[Store] Seeded/loaded local JSON demo data store.');
    }
  }

  server.listen(config.port, '0.0.0.0', () => {
    console.log(`[Server] ReuniteAI API listening on http://0.0.0.0:${config.port}`);
    console.log(
      `[AI] Mode: ${config.hasGemini ? `Live Gemini (${config.geminiModel})` : 'Fallback/Demo Mode'}`
    );
  });
}

startServer();
