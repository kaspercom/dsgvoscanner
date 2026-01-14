const express = require('express');
const cors = require('cors');
const path = require('path');
const scanRoutes = require('./routes/scan');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Serve static files (for PDF downloads)
app.use('/reports', express.static(path.join(__dirname, '../reports')));

// Routes
app.use('/api/scan', scanRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'DSGVO Scanner Backend läuft' });
});

app.listen(PORT, () => {
  console.log(`🔍 DSGVO Scanner Backend läuft auf Port ${PORT}`);
});
