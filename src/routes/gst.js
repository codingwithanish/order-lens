const express = require('express');
const { verifyShopifyAuth } = require('../middleware/auth');
const { docClient, TABLES } = require('../config/database');
const { QueryCommand, GetCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');
const { generateGSTReport } = require('../services/reportGenerator');
const GSTCalculator = require('../services/gstCalculator');
const { logger } = require('../utils/logger');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();

router.use(verifyShopifyAuth);

router.get('/', async (req, res) => {
  try {
    const { shop } = req;
    const { limit = 50, last_key } = req.query;

    let queryParams = {
      TableName: TABLES.GST_REPORTS,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk_prefix)',
      ExpressionAttributeValues: {
        ':pk': `client#${shop}`,
        ':sk_prefix': 'report#'
      },
      Limit: parseInt(limit),
      ScanIndexForward: false
    };

    if (last_key) {
      queryParams.ExclusiveStartKey = JSON.parse(Buffer.from(last_key, 'base64').toString());
    }

    const result = await docClient.send(new QueryCommand(queryParams));

    const response = {
      gst_reports: result.Items || [],
      count: result.Items?.length || 0
    };

    if (result.LastEvaluatedKey) {
      response.next_key = Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64');
    }

    res.json(response);
    
  } catch (error) {
    logger.error('Failed to fetch GST reports:', error);
    res.status(500).json({ error: 'Failed to fetch GST reports' });
  }
});

router.get('/:reportId', async (req, res) => {
  try {
    const { shop } = req;
    const { reportId } = req.params;

    const result = await docClient.send(new GetCommand({
      TableName: TABLES.GST_REPORTS,
      Key: {
        PK: `client#${shop}`,
        SK: `report#${reportId}`
      }
    }));

    if (!result.Item) {
      return res.status(404).json({ error: 'GST report not found' });
    }

    res.json(result.Item);
    
  } catch (error) {
    logger.error('Failed to fetch GST report:', error);
    res.status(500).json({ error: 'Failed to fetch GST report' });
  }
});

router.post('/generate', async (req, res) => {
  try {
    const { shop } = req;
    const { start_date, end_date, format = 'pdf' } = req.body;

    if (!start_date || !end_date) {
      return res.status(400).json({ error: 'Start date and end date are required' });
    }

    const startDate = new Date(start_date);
    const endDate = new Date(end_date);
    
    if (startDate >= endDate) {
      return res.status(400).json({ error: 'Start date must be before end date' });
    }

    const ordersQuery = {
      TableName: TABLES.ORDERS,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk_prefix)',
      FilterExpression: 'order_date BETWEEN :start_date AND :end_date AND fulfillment_status = :status',
      ExpressionAttributeValues: {
        ':pk': `client#${shop}`,
        ':sk_prefix': 'order#',
        ':start_date': start_date,
        ':end_date': end_date,
        ':status': 'fulfilled'
      }
    };

    const ordersResult = await docClient.send(new QueryCommand(ordersQuery));
    const orders = ordersResult.Items || [];

    const gstReportData = GSTCalculator.generateGSTReport(orders, start_date, end_date);
    
    const reportId = uuidv4();
    const reportUrls = await generateGSTReport(shop, reportId, gstReportData, format);

    const reportData = {
      PK: `client#${shop}`,
      SK: `report#${reportId}`,
      start_date: start_date,
      end_date: end_date,
      total_invoices: gstReportData.summary.total_invoices,
      total_taxable: gstReportData.summary.total_taxable_amount,
      cgst_total: gstReportData.summary.total_cgst,
      sgst_total: gstReportData.summary.total_sgst,
      igst_total: gstReportData.summary.total_igst,
      pdf_url: reportUrls.pdf,
      excel_url: reportUrls.excel,
      generated_at: new Date().toISOString()
    };

    await docClient.send(new PutCommand({
      TableName: TABLES.GST_REPORTS,
      Item: reportData
    }));

    res.json({
      report_id: reportId,
      ...reportUrls,
      summary: gstReportData.summary,
      period: gstReportData.period
    });
    
  } catch (error) {
    logger.error('Failed to generate GST report:', error);
    res.status(500).json({ error: 'Failed to generate GST report' });
  }
});

router.get('/summary/:period', async (req, res) => {
  try {
    const { shop } = req;
    const { period } = req.params;

    let startDate, endDate;
    const now = new Date();
    
    switch (period) {
      case 'monthly':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        break;
      case 'quarterly':
        const quarter = Math.floor(now.getMonth() / 3);
        startDate = new Date(now.getFullYear(), quarter * 3, 1);
        endDate = new Date(now.getFullYear(), quarter * 3 + 3, 0);
        break;
      case 'yearly':
        startDate = new Date(now.getFullYear(), 0, 1);
        endDate = new Date(now.getFullYear(), 11, 31);
        break;
      default:
        return res.status(400).json({ error: 'Invalid period. Use monthly, quarterly, or yearly' });
    }

    const ordersQuery = {
      TableName: TABLES.ORDERS,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk_prefix)',
      FilterExpression: 'order_date BETWEEN :start_date AND :end_date AND fulfillment_status = :status',
      ExpressionAttributeValues: {
        ':pk': `client#${shop}`,
        ':sk_prefix': 'order#',
        ':start_date': startDate.toISOString(),
        ':end_date': endDate.toISOString(),
        ':status': 'fulfilled'
      }
    };

    const ordersResult = await docClient.send(new QueryCommand(ordersQuery));
    const orders = ordersResult.Items || [];

    const summary = GSTCalculator.generateGSTReport(
      orders, 
      startDate.toISOString(), 
      endDate.toISOString()
    );

    res.json(summary);
    
  } catch (error) {
    logger.error('Failed to fetch GST summary:', error);
    res.status(500).json({ error: 'Failed to fetch GST summary' });
  }
});

module.exports = router;