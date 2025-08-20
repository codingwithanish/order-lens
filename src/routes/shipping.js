const express = require('express');
const { verifyShopifyAuth } = require('../middleware/auth');
const { docClient, TABLES } = require('../config/database');
const { QueryCommand, GetCommand, PutCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { generateShippingReceipt } = require('../services/pdfGenerator');
const { logger } = require('../utils/logger');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();

router.use(verifyShopifyAuth);

router.get('/', async (req, res) => {
  try {
    const { shop } = req;
    const { limit = 50, last_key } = req.query;

    let queryParams = {
      TableName: TABLES.SHIPPING_RECEIPTS,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk_prefix)',
      ExpressionAttributeValues: {
        ':pk': `client#${shop}`,
        ':sk_prefix': 'receipt#'
      },
      Limit: parseInt(limit),
      ScanIndexForward: false
    };

    if (last_key) {
      queryParams.ExclusiveStartKey = JSON.parse(Buffer.from(last_key, 'base64').toString());
    }

    const result = await docClient.send(new QueryCommand(queryParams));

    const response = {
      shipping_receipts: result.Items || [],
      count: result.Items?.length || 0
    };

    if (result.LastEvaluatedKey) {
      response.next_key = Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64');
    }

    res.json(response);
    
  } catch (error) {
    logger.error('Failed to fetch shipping receipts:', error);
    res.status(500).json({ error: 'Failed to fetch shipping receipts' });
  }
});

router.get('/:receiptId', async (req, res) => {
  try {
    const { shop } = req;
    const { receiptId } = req.params;

    const result = await docClient.send(new GetCommand({
      TableName: TABLES.SHIPPING_RECEIPTS,
      Key: {
        PK: `client#${shop}`,
        SK: `receipt#${receiptId}`
      }
    }));

    if (!result.Item) {
      return res.status(404).json({ error: 'Shipping receipt not found' });
    }

    res.json(result.Item);
    
  } catch (error) {
    logger.error('Failed to fetch shipping receipt:', error);
    res.status(500).json({ error: 'Failed to fetch shipping receipt' });
  }
});

router.post('/generate', async (req, res) => {
  try {
    const { shop } = req;
    const { order_id } = req.body;

    if (!order_id) {
      return res.status(400).json({ error: 'Order ID is required' });
    }

    const order = await docClient.send(new GetCommand({
      TableName: TABLES.ORDERS,
      Key: {
        PK: `client#${shop}`,
        SK: `order#${order_id}`
      }
    }));

    if (!order.Item) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (order.Item.fulfillment_status !== 'fulfilled') {
      return res.status(400).json({ error: 'Order must be fulfilled to generate shipping receipt' });
    }

    const receiptId = uuidv4();
    const receiptUrl = await generateShippingReceipt(shop, order_id, receiptId);

    const receiptData = {
      PK: `client#${shop}`,
      SK: `receipt#${receiptId}`,
      order_id: order_id,
      pdf_url: receiptUrl,
      generated_at: new Date().toISOString(),
      printed: false
    };

    await docClient.send(new PutCommand({
      TableName: TABLES.SHIPPING_RECEIPTS,
      Item: receiptData
    }));

    await docClient.send(new UpdateCommand({
      TableName: TABLES.ORDERS,
      Key: {
        PK: `client#${shop}`,
        SK: `order#${order_id}`
      },
      UpdateExpression: 'SET shipping_ref = :shipping_ref, updated_at = :updated',
      ExpressionAttributeValues: {
        ':shipping_ref': receiptUrl,
        ':updated': new Date().toISOString()
      }
    }));

    res.json({
      receipt_id: receiptId,
      pdf_url: receiptUrl,
      order_id: order_id
    });
    
  } catch (error) {
    logger.error('Failed to generate shipping receipt:', error);
    res.status(500).json({ error: 'Failed to generate shipping receipt' });
  }
});

router.post('/print', async (req, res) => {
  try {
    const { shop } = req;
    const { receipt_id } = req.body;

    if (!receipt_id) {
      return res.status(400).json({ error: 'Receipt ID is required' });
    }

    const receipt = await docClient.send(new GetCommand({
      TableName: TABLES.SHIPPING_RECEIPTS,
      Key: {
        PK: `client#${shop}`,
        SK: `receipt#${receipt_id}`
      }
    }));

    if (!receipt.Item) {
      return res.status(404).json({ error: 'Shipping receipt not found' });
    }

    await docClient.send(new UpdateCommand({
      TableName: TABLES.SHIPPING_RECEIPTS,
      Key: {
        PK: `client#${shop}`,
        SK: `receipt#${receipt_id}`
      },
      UpdateExpression: 'SET printed = :printed, printed_at = :printed_at',
      ExpressionAttributeValues: {
        ':printed': true,
        ':printed_at': new Date().toISOString()
      }
    }));

    res.json({ 
      status: 'success', 
      message: 'Shipping receipt marked as printed',
      pdf_url: receipt.Item.pdf_url
    });
    
  } catch (error) {
    logger.error('Failed to mark shipping receipt as printed:', error);
    res.status(500).json({ error: 'Failed to process print request' });
  }
});

module.exports = router;