const express = require('express');
const cors = require('cors');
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

app.use(notFound);
app.use(errorHandler);

module.exports = app;