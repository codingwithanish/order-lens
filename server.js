const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
require('dotenv').config();

const authRoutes = require('./src/routes/auth');
const orderRoutes = require('./src/routes/orders');
const invoiceRoutes = require('./src/routes/invoices');
const shippingRoutes = require('./src/routes/shipping');
const gstRoutes = require('./src/routes/gst');
const webhookRoutes = require('./src/routes/webhooks');

const { initializeDatabase } = require('./src/config/database');
const storageService = require('./src/config/storage');
const { logger } = require('./src/utils/logger');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet());
app.use(cors({
  origin: process.env.SHOPIFY_APP_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(morgan('combined', { stream: { write: message => logger.info(message.trim()) } }));

app.use('/webhooks', express.raw({ type: 'application/json' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/auth', authRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/shipping-receipts', shippingRoutes);
app.use('/api/gst-reports', gstRoutes);
app.use('/webhooks', webhookRoutes);

app.use(express.static(path.join(__dirname, 'frontend/out')));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'frontend/out/index.html'));
});

app.use((err, req, res, next) => {
  logger.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

async function startServer() {
  try {
    await initializeDatabase();
    await storageService.initializeBucket();
    
    app.listen(PORT, () => {
      logger.info(`Order Lens server running on port ${PORT}`);
      console.log(`Server is running on http://localhost:${PORT}`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();