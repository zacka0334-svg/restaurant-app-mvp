// Entry point of the backend. Run with: npm run dev
require('dotenv').config(); // loads PORT, MONGO_URI, JWT_SECRET from .env

const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const menuRoutes = require('./routes/menuRoutes');
const tableRoutes = require('./routes/tableRoutes');
const orderRoutes = require('./routes/orderRoutes');
const reservationRoutes = require('./routes/reservationRoutes');
const paymentRoutes = require('./routes/paymentRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors()); // allow the app / browser to call this server
app.use(express.json()); // read JSON request bodies into req.body

// Online (Netlify) express.json() sometimes gets an empty body, so we read it
// from the raw text that netlify/functions/api.js saved for us.
app.use((req, res, next) => {
  const b = req.body;
  const empty = !b || Buffer.isBuffer(b) || typeof b === 'string' || Object.keys(b).length === 0;
  if (empty && req.rawBodyText) {
    try {
      req.body = JSON.parse(req.rawBodyText);
    } catch {
      return res.status(400).json({ message: 'Request body is not valid JSON' });
    }
  }
  next();
});

// Online (Netlify / Vercel) start() below does not run, so each request first
// makes sure MongoDB is connected. The connection is made only once.
let dbConnection = null;
app.use(async (req, res, next) => {
  if (!dbConnection) dbConnection = connectDB();
  await dbConnection;
  next();
});

// Quick check that the server is alive (open it in the phone's browser).
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', time: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/tables', tableRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/payments', paymentRoutes); // JazzCash / EasyPaisa sandbox

// Any URL that did not match a route above.
app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

// Error handler (must have 4 arguments). Catches anything that was thrown.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Request body is not valid JSON' });
  }
  console.error(err);
  res.status(500).json({ message: err.message || 'Server error' });
});

async function start() {
  if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
    console.error('MONGO_URI and JWT_SECRET must be set in server/.env (see .env.example)');
    process.exit(1);
  }
  dbConnection = connectDB();
  await dbConnection;
  // 0.0.0.0 = listen on the Wi-Fi address too, so the phone can reach it.
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

// On the laptop ("npm run dev") this file is run directly, so we start the
// server ourselves. Netlify / Vercel only import the app, so start() does not run.
if (require.main === module) {
  start();
}

module.exports = app; // Netlify / Vercel use this exported app
