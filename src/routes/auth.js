const express = require('express');
const shopify = require('../config/shopify');
const { docClient, TABLES } = require('../config/database');
const { PutCommand, GetCommand } = require('@aws-sdk/lib-dynamodb');
const { logger } = require('../utils/logger');
const crypto = require('crypto');

const router = express.Router();

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY;

function encrypt(text) {
  const cipher = crypto.createCipher('aes-256-cbc', ENCRYPTION_KEY);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return encrypted;
}

function decrypt(encryptedText) {
  const decipher = crypto.createDecipher('aes-256-cbc', ENCRYPTION_KEY);
  let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

router.get('/', async (req, res) => {
  try {
    const { shop } = req.query;
    
    if (!shop) {
      return res.status(400).json({ error: 'Shop parameter required' });
    }

    const authRoute = await shopify.auth.begin({
      shop: shopify.utils.sanitizeShop(shop, true),
      callbackPath: '/auth/callback',
      isOnline: false,
      rawRequest: req,
      rawResponse: res
    });

    res.redirect(authRoute);
  } catch (error) {
    logger.error('Auth initiation failed:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
});

router.get('/callback', async (req, res) => {
  try {
    const callback = await shopify.auth.callback({
      rawRequest: req,
      rawResponse: res
    });

    const { session } = callback;
    const shop = session.shop;
    const accessToken = session.accessToken;

    const existingClient = await docClient.send(new GetCommand({
      TableName: TABLES.CLIENTS,
      Key: {
        PK: `client#${shop}`,
        SK: 'meta'
      }
    }));

    const clientData = {
      PK: `client#${shop}`,
      SK: 'meta',
      shop_domain: shop,
      access_token: encrypt(accessToken),
      plan_type: 'basic',
      created_at: existingClient.Item?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    await docClient.send(new PutCommand({
      TableName: TABLES.CLIENTS,
      Item: clientData
    }));

    await setupWebhooks(shop, accessToken);

    logger.info(`Client ${shop} authenticated successfully`);
    
    const redirectUrl = `https://${shop}/admin/apps/${process.env.SHOPIFY_API_KEY}`;
    res.redirect(redirectUrl);
    
  } catch (error) {
    logger.error('Auth callback failed:', error);
    res.status(500).json({ error: 'Authentication callback failed' });
  }
});

async function setupWebhooks(shop, accessToken) {
  try {
    const client = new shopify.clients.Rest({ session: { shop, accessToken } });
    
    const webhooks = [
      {
        webhook: {
          topic: 'orders/create',
          address: `${process.env.SHOPIFY_APP_URL}/webhooks/orders/create`,
          format: 'json'
        }
      },
      {
        webhook: {
          topic: 'orders/fulfilled',
          address: `${process.env.SHOPIFY_APP_URL}/webhooks/orders/fulfilled`,
          format: 'json'
        }
      },
      {
        webhook: {
          topic: 'orders/cancelled',
          address: `${process.env.SHOPIFY_APP_URL}/webhooks/orders/cancelled`,
          format: 'json'
        }
      }
    ];

    for (const webhookData of webhooks) {
      await client.post({ path: 'webhooks', data: webhookData });
    }

    logger.info(`Webhooks set up for ${shop}`);
  } catch (error) {
    logger.error('Webhook setup failed:', error);
    throw error;
  }
}

module.exports = router;