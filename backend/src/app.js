require('dotenv').config();
const express    = require('express');
const cors       = require('cors');
const helmet     = require('helmet');
const rateLimit  = require('express-rate-limit');
const errorHandler = require('./middlewares/errorHandler.middleware');

// Routes
const authRoutes     = require('./modules/users/auth.routes');
const usersRoutes    = require('./modules/users/users.routes');
const vehiclesRoutes = require('./modules/vehicles/vehicles.routes');
const driversRoutes  = require('./modules/drivers/drivers.routes');
const fuelRoutes     = require('./modules/fuel/fuel.routes');
const reportsRoutes  = require('./modules/reports/reports.routes');
const auditRoutes    = require('./modules/audit/audit.routes');
const configRoutes   = require('./modules/config/config.routes');
const aiRoutes       = require('./modules/ai/ai.routes');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Security ──────────────────────────────────────────────────────────────────
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}));

// ── Rate limiting ─────────────────────────────────────────────────────────────
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados pedidos. Tente mais tarde.' },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Demasiadas tentativas de login. Aguarde 15 minutos.' },
});

app.use(limiter);

// ── Body parsers ──────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ── Logger simples ────────────────────────────────────────────────────────────
app.use((req, _res, next) => {
  if (process.env.NODE_ENV === 'development') {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  }
  next();
});

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', version: '1.0.0', timestamp: new Date().toISOString() });
});

// ── API Routes ────────────────────────────────────────────────────────────────
app.use('/api/auth',     loginLimiter, authRoutes);
app.use('/api/users',    usersRoutes);
app.use('/api/vehicles', vehiclesRoutes);
app.use('/api/drivers',  driversRoutes);
app.use('/api/fuel',     fuelRoutes);
app.use('/api/reports',  reportsRoutes);
app.use('/api/audit',    auditRoutes);
app.use('/api/config',   configRoutes);
app.use('/api/ai',       aiRoutes);

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: 'Rota não encontrada.' });
});

// ── Error handler ─────────────────────────────────────────────────────────────
app.use(errorHandler);

// ── Start ─────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀 Fuel Analytics API running on http://localhost:${PORT}`);
  console.log(`   Env: ${process.env.NODE_ENV || 'development'}`);
  console.log(`   Health: http://localhost:${PORT}/health\n`);
});

module.exports = app;
