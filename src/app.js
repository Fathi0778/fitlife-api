const express = require('express');
const cors = require('cors');
const requireAuth = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/error-handler');

const app = express();

app.use(cors());
app.use(express.json({ limit: '10kb' }));

// Public check that the service is running (no login needed).
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'fitlife-api',
    time: new Date().toISOString(),
  });
});

// Protected routes (need a Firebase ID token).
app.get('/api/me', requireAuth, (req, res) => {
  res.json({ uid: req.uid, email: req.email });
});
app.use('/api/records', require('./routes/records'));
app.use('/api/reports', require('./routes/reports'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
