const shopify = require('../config/shopify');
const { docClient, TABLES } = require('../config/database');
const { GetCommand } = require('@aws-sdk/lib-dynamodb');
const { logger } = require('../utils/logger');

async function verifyShopifyAuth(req, res, next) {
  try {
    const shop = req.query.shop || req.headers['x-shopify-shop-domain'];
    
    if (!shop) {
      return res.status(401).json({ error: 'Shop domain required' });
    }

    const client = await docClient.send(new GetCommand({
      TableName: TABLES.CLIENTS,
      Key: {
        PK: `client#${shop}`,
        SK: 'meta'
      }
    }));

    if (!client.Item) {
      return res.status(401).json({ error: 'Shop not authenticated' });
    }

    req.shop = shop;
    req.accessToken = client.Item.access_token;
    req.client = client.Item;
    
    next();
  } catch (error) {
    logger.error('Auth verification failed:', error);
    res.status(500).json({ error: 'Authentication verification failed' });
  }
}

async function verifyWebhook(req, res, next) {
  try {
    const hmac = req.get('X-Shopify-Hmac-Sha256');
    const body = req.body;
    const shop = req.get('X-Shopify-Shop-Domain');

    if (!hmac || !shop) {
      return res.status(401).json({ error: 'Missing webhook headers' });
    }

    const isValid = shopify.webhooks.verify(body, hmac);
    
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    req.shop = shop;
    next();
  } catch (error) {
    logger.error('Webhook verification failed:', error);
    res.status(500).json({ error: 'Webhook verification failed' });
  }
}

module.exports = {
  verifyShopifyAuth,
  verifyWebhook
};