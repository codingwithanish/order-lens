const express = require('express');
const { verifyShopifyAuth } = require('../middleware/auth');
const { docClient, TABLES } = require('../config/database');
const { QueryCommand, GetCommand, PutCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { generateInvoice } = require('../services/pdfGenerator');
const { sendEmail } = require('../services/emailService');
const { logger } = require('../utils/logger');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();

router.use(verifyShopifyAuth);

router.get('/', async (req, res) => {
  try {
    const { shop } = req;
    const { limit = 50, last_key } = req.query;

    let queryParams = {
      TableName: TABLES.INVOICES,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk_prefix)',
      ExpressionAttributeValues: {
        ':pk': `client#${shop}`,
        ':sk_prefix': 'invoice#'
      },
      Limit: parseInt(limit),
      ScanIndexForward: false
    };

    if (last_key) {
      queryParams.ExclusiveStartKey = JSON.parse(Buffer.from(last_key, 'base64').toString());
    }

    const result = await docClient.send(new QueryCommand(queryParams));

    const response = {
      invoices: result.Items || [],
      count: result.Items?.length || 0
    };

    if (result.LastEvaluatedKey) {
      response.next_key = Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64');
    }

    res.json(response);
    
  } catch (error) {
    logger.error('Failed to fetch invoices:', error);
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
});

router.get('/:invoiceId', async (req, res) => {
  try {
    const { shop } = req;
    const { invoiceId } = req.params;

    const result = await docClient.send(new GetCommand({
      TableName: TABLES.INVOICES,
      Key: {
        PK: `client#${shop}`,
        SK: `invoice#${invoiceId}`
      }
    }));

    if (!result.Item) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    res.json(result.Item);
    
  } catch (error) {
    logger.error('Failed to fetch invoice:', error);
    res.status(500).json({ error: 'Failed to fetch invoice' });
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

    const invoiceId = uuidv4();
    const invoiceUrl = await generateInvoice(shop, order_id, invoiceId);

    const invoiceData = {
      PK: `client#${shop}`,
      SK: `invoice#${invoiceId}`,
      order_id: order_id,
      pdf_url: invoiceUrl,
      generated_at: new Date().toISOString(),
      emailed: false,
      printed: false
    };

    await docClient.send(new PutCommand({
      TableName: TABLES.INVOICES,
      Item: invoiceData
    }));

    await docClient.send(new UpdateCommand({
      TableName: TABLES.ORDERS,
      Key: {
        PK: `client#${shop}`,
        SK: `order#${order_id}`
      },
      UpdateExpression: 'SET invoice_ref = :invoice_ref, updated_at = :updated',
      ExpressionAttributeValues: {
        ':invoice_ref': invoiceUrl,
        ':updated': new Date().toISOString()
      }
    }));

    res.json({
      invoice_id: invoiceId,
      pdf_url: invoiceUrl,
      order_id: order_id
    });
    
  } catch (error) {
    logger.error('Failed to generate invoice:', error);
    res.status(500).json({ error: 'Failed to generate invoice' });
  }
});

router.post('/email', async (req, res) => {
  try {
    const { shop } = req;
    const { invoice_id, recipient_email } = req.body;

    if (!invoice_id) {
      return res.status(400).json({ error: 'Invoice ID is required' });
    }

    const invoice = await docClient.send(new GetCommand({
      TableName: TABLES.INVOICES,
      Key: {
        PK: `client#${shop}`,
        SK: `invoice#${invoice_id}`
      }
    }));

    if (!invoice.Item) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    const order = await docClient.send(new GetCommand({
      TableName: TABLES.ORDERS,
      Key: {
        PK: `client#${shop}`,
        SK: `order#${invoice.Item.order_id}`
      }
    }));

    const email = recipient_email || order.Item?.customer_email;
    
    if (!email) {
      return res.status(400).json({ error: 'Recipient email is required' });
    }

    await sendEmail({
      to: email,
      subject: `Invoice for Order #${invoice.Item.order_id}`,
      text: `Please find attached the invoice for your order #${invoice.Item.order_id}.`,
      attachments: [{
        filename: `invoice-${invoice.Item.order_id}.pdf`,
        path: invoice.Item.pdf_url
      }]
    });

    await docClient.send(new UpdateCommand({
      TableName: TABLES.INVOICES,
      Key: {
        PK: `client#${shop}`,
        SK: `invoice#${invoice_id}`
      },
      UpdateExpression: 'SET emailed = :emailed, emailed_at = :emailed_at',
      ExpressionAttributeValues: {
        ':emailed': true,
        ':emailed_at': new Date().toISOString()
      }
    }));

    res.json({ status: 'success', message: 'Invoice emailed successfully' });
    
  } catch (error) {
    logger.error('Failed to email invoice:', error);
    res.status(500).json({ error: 'Failed to email invoice' });
  }
});

module.exports = router;