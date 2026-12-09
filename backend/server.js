const path = require('node:path');
const express = require('express');

const productRoutes = require('./routes/products');
const billRoutes = require('./routes/bills');
const dashboardRoutes = require('./routes/dashboard');
const reportRoutes = require('./routes/reports');
const settingsRoutes = require('./routes/settings');

const PORT = process.env.PORT || 3000;

const app = express();
// The limit is raised so a backup file with many bills can be restored.
app.use(express.json({ limit: '10mb' }));

// Backend API
app.use('/api/products', productRoutes);
app.use('/api/bills', billRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Frontend pages
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// Sends every error back as JSON, so the page can show it.
app.use((error, req, res, next) => {
  if (!error.status) console.error(error);
  res.status(error.status || 500).json({
    error: error.status ? error.message : 'Something went wrong on the server',
  });
});

// Only this computer can open the app, because there is no login.
app.listen(PORT, '127.0.0.1', () => {
  console.log(`Retail Billing App is running at http://localhost:${PORT}`);
});
