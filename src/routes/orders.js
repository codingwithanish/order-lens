const express = require('express');
const { verifyShopifyAuth } = require('../middleware/auth');
const { docClient, TABLES } = require('../config/database');
const { QueryCommand, GetCommand } = require('@aws-sdk/lib-dynamodb');
const { logger } = require('../utils/logger');

const router = express.Router();

router.use(verifyShopifyAuth);

router.get('/', async (req, res) => {
  try {
    const { shop } = req;
    const { start_date, end_date, status, limit = 50, last_key } = req.query;

    let queryParams = {
      TableName: TABLES.ORDERS,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk_prefix)',
      ExpressionAttributeValues: {
        ':pk': `client#${shop}`,
        ':sk_prefix': 'order#'
      },
      Limit: parseInt(limit),
      ScanIndexForward: false
    };

    if (last_key) {
      queryParams.ExclusiveStartKey = JSON.parse(Buffer.from(last_key, 'base64').toString());
    }

    if (start_date || end_date || status) {
      let filterExpression = '';
      
      if (start_date) {
        queryParams.ExpressionAttributeValues[':start_date'] = start_date;
        filterExpression += 'order_date >= :start_date';
      }
      
      if (end_date) {
        queryParams.ExpressionAttributeValues[':end_date'] = end_date;
        filterExpression += (filterExpression ? ' AND ' : '') + 'order_date <= :end_date';
      }
      
      if (status) {
        queryParams.ExpressionAttributeValues[':status'] = status;
        filterExpression += (filterExpression ? ' AND ' : '') + 'fulfillment_status = :status';
      }
      
      if (filterExpression) {
        queryParams.FilterExpression = filterExpression;
      }
    }

    const result = await docClient.send(new QueryCommand(queryParams));

    const response = {
      orders: result.Items || [],
      count: result.Items?.length || 0
    };

    if (result.LastEvaluatedKey) {
      response.next_key = Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64');
    }

    res.json(response);
    
  } catch (error) {
    logger.error('Failed to fetch orders:', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

router.get('/:orderId', async (req, res) => {
  try {
    const { shop } = req;
    const { orderId } = req.params;

    const result = await docClient.send(new GetCommand({
      TableName: TABLES.ORDERS,
      Key: {
        PK: `client#${shop}`,
        SK: `order#${orderId}`
      }
    }));

    if (!result.Item) {
      return res.status(404).json({ error: 'Order not found' });
    }

    res.json(result.Item);
    
  } catch (error) {
    logger.error('Failed to fetch order:', error);
    res.status(500).json({ error: 'Failed to fetch order' });
  }
});

router.get('/:orderId/invoice', async (req, res) => {
  try {
    const { shop } = req;
    const { orderId } = req.params;

    const order = await docClient.send(new GetCommand({
      TableName: TABLES.ORDERS,
      Key: {
        PK: `client#${shop}`,
        SK: `order#${orderId}`
      }
    }));

    if (!order.Item) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (!order.Item.invoice_ref) {
      return res.status(404).json({ error: 'Invoice not generated for this order' });
    }

    res.json({
      order_id: orderId,
      invoice_url: order.Item.invoice_ref,
      generated_at: order.Item.updated_at
    });
    
  } catch (error) {
    logger.error('Failed to fetch order invoice:', error);
    res.status(500).json({ error: 'Failed to fetch order invoice' });
  }
});

router.get('/:orderId/shipping-receipt', async (req, res) => {
  try {
    const { shop } = req;
    const { orderId } = req.params;

    const order = await docClient.send(new GetCommand({
      TableName: TABLES.ORDERS,
      Key: {
        PK: `client#${shop}`,
        SK: `order#${orderId}`
      }
    }));

    if (!order.Item) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (!order.Item.shipping_ref) {
      return res.status(404).json({ error: 'Shipping receipt not generated for this order' });
    }

    res.json({
      order_id: orderId,
      shipping_receipt_url: order.Item.shipping_ref,
      generated_at: order.Item.updated_at
    });
    
  } catch (error) {
    logger.error('Failed to fetch shipping receipt:', error);
    res.status(500).json({ error: 'Failed to fetch shipping receipt' });
  }
});

module.exports = router;