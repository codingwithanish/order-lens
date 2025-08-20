const express = require('express');
const { verifyWebhook } = require('../middleware/auth');
const { docClient, TABLES } = require('../config/database');
const { PutCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { logger } = require('../utils/logger');
const GSTCalculator = require('../services/gstCalculator');
const { generateInvoice } = require('../services/pdfGenerator');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();

router.post('/orders/create', verifyWebhook, async (req, res) => {
  try {
    const order = req.body;
    const shop = req.shop;
    
    logger.info(`Processing order creation for shop: ${shop}, order: ${order.id}`);

    const orderItems = order.line_items.map(item => ({
      id: item.id,
      variant_id: item.variant_id,
      product_id: item.product_id,
      title: item.title,
      name: item.name,
      sku: item.sku,
      quantity: item.quantity,
      price: parseFloat(item.price),
      gst_rate: item.properties?.find(p => p.name === 'gst_rate')?.value || 18
    }));

    const billingAddress = order.billing_address;
    const shippingAddress = order.shipping_address;
    
    const gstCalculation = GSTCalculator.calculateOrderGST(
      orderItems,
      billingAddress?.province_code,
      shippingAddress?.province_code
    );

    const orderData = {
      PK: `client#${shop}`,
      SK: `order#${order.id}`,
      order_id: order.id.toString(),
      customer_id: order.customer?.id?.toString(),
      customer_name: `${order.customer?.first_name || ''} ${order.customer?.last_name || ''}`.trim(),
      customer_email: order.customer?.email,
      billing_address: billingAddress,
      shipping_address: shippingAddress,
      total_price: parseFloat(order.total_price),
      currency: order.currency,
      fulfillment_status: order.fulfillment_status || 'pending',
      financial_status: order.financial_status,
      order_items: gstCalculation.items,
      cgst_amount: gstCalculation.summary.total_cgst,
      sgst_amount: gstCalculation.summary.total_sgst,
      igst_amount: gstCalculation.summary.total_igst,
      total_invoice_value: gstCalculation.summary.grand_total,
      order_date: order.created_at,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    await docClient.send(new PutCommand({
      TableName: TABLES.ORDERS,
      Item: orderData
    }));

    logger.info(`Order ${order.id} stored successfully for shop ${shop}`);
    res.status(200).json({ status: 'success' });
    
  } catch (error) {
    logger.error('Order creation webhook failed:', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

router.post('/orders/fulfilled', verifyWebhook, async (req, res) => {
  try {
    const order = req.body;
    const shop = req.shop;
    
    logger.info(`Processing order fulfillment for shop: ${shop}, order: ${order.id}`);

    await docClient.send(new UpdateCommand({
      TableName: TABLES.ORDERS,
      Key: {
        PK: `client#${shop}`,
        SK: `order#${order.id}`
      },
      UpdateExpression: 'SET fulfillment_status = :status, updated_at = :updated',
      ExpressionAttributeValues: {
        ':status': 'fulfilled',
        ':updated': new Date().toISOString()
      }
    }));

    const invoiceId = uuidv4();
    try {
      const invoiceUrl = await generateInvoice(shop, order.id.toString(), invoiceId);
      
      const invoiceData = {
        PK: `client#${shop}`,
        SK: `invoice#${invoiceId}`,
        order_id: order.id.toString(),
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
          SK: `order#${order.id}`
        },
        UpdateExpression: 'SET invoice_ref = :invoice_ref',
        ExpressionAttributeValues: {
          ':invoice_ref': invoiceUrl
        }
      }));

      logger.info(`Invoice generated for order ${order.id}`);
    } catch (invoiceError) {
      logger.error('Invoice generation failed:', invoiceError);
    }

    res.status(200).json({ status: 'success' });
    
  } catch (error) {
    logger.error('Order fulfillment webhook failed:', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

router.post('/orders/cancelled', verifyWebhook, async (req, res) => {
  try {
    const order = req.body;
    const shop = req.shop;
    
    logger.info(`Processing order cancellation for shop: ${shop}, order: ${order.id}`);

    await docClient.send(new UpdateCommand({
      TableName: TABLES.ORDERS,
      Key: {
        PK: `client#${shop}`,
        SK: `order#${order.id}`
      },
      UpdateExpression: 'SET fulfillment_status = :status, updated_at = :updated',
      ExpressionAttributeValues: {
        ':status': 'cancelled',
        ':updated': new Date().toISOString()
      }
    }));

    res.status(200).json({ status: 'success' });
    
  } catch (error) {
    logger.error('Order cancellation webhook failed:', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

module.exports = router;