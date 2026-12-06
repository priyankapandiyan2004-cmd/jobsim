require('dotenv').config();
const crypto = require('crypto');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const connectDB = require('./config/db');
const { notFound, errorHandler } = require('./middleware/errorHandler');

if (process.env.STORAGE_MODE !== 'mongodb' && !process.env.JWT_SECRET) {
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  console.log('Using a temporary JWT secret for this in-memory server session.');
}

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
  console.error('JWT_SECRET is missing or too short (use at least 16 random characters). Check your .env file.');
  process.exit(1);
}

const app = express();
// All scripts, styles and fonts are served from /public (vendored), so the CSP can stay strict.
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      fontSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"]
    }
  }
}));
// Frontend is served by this same server, so same-origin requests need no CORS. Allow extra origins only via CORS_ORIGIN.
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : false }));
app.use(express.json({ limit: '200kb' }));

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/dashboard', require('./routes/dashboardRoutes'));
app.use('/api/rounds', require('./routes/roundRoutes'));
app.use('/api/aptitude', require('./routes/aptitudeRoutes'));
app.use('/api/coding', require('./routes/codingRoutes'));
app.use('/api/technical', require('./routes/technicalRoutes'));
app.use('/api/hr', require('./routes/hrRoutes'));
app.use('/api/results', require('./routes/resultRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api', notFound);

app.use(express.static(path.join(__dirname, 'public')));
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
connectDB().then(() => app.listen(PORT, () => console.log(`JobSim running at http://localhost:${PORT}`)));
