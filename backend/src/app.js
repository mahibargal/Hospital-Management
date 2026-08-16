const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const authRoutes = require('./routes/authRoutes');
const apiRoutes = require('./routes/apiRoutes');
const { errorHandler } = require('./middleware/errorHandler');

const app = express();

app.set('trust proxy', 1);

const corsOrigin = process.env.CLIENT_URL
  || process.env.RENDER_EXTERNAL_URL
  || 'http://localhost:5173';

app.use(cors({
  origin: corsOrigin,
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Prescription PDFs are served only via authenticated /api/prescriptions/:id/pdf — not public static files.

app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'Hospital Management API is running', timestamp: new Date().toISOString() });
});

if (process.env.USE_IN_MEMORY_DB === 'true') {
  app.post('/api/dev/bootstrap', async (req, res, next) => {
    try {
      const { bootstrapDevAccounts } = require('./database/memoryDb');
      await bootstrapDevAccounts();
      res.json({ success: true, message: 'Dev accounts bootstrapped (super admin ensured)' });
    } catch (err) {
      next(err);
    }
  });
}

app.use('/api/auth', authRoutes);
app.use('/api', apiRoutes);

if (process.env.SERVE_STATIC === 'true') {
  const staticDir = path.join(__dirname, '../public');
  app.use(express.static(staticDir, { index: 'index.html' }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/ws')) {
      return next();
    }
    return res.sendFile(path.join(staticDir, 'index.html'), (err) => {
      if (err) next(err);
    });
  });
} else {
  app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Route not found' });
  });
}

app.use(errorHandler);

module.exports = app;
