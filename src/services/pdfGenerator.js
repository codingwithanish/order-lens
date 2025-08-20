const PDFDocument = require('pdfkit');
const { docClient, TABLES } = require('../config/database');
const { GetCommand } = require('@aws-sdk/lib-dynamodb');
const storageService = require('../config/storage');
const { logger } = require('../utils/logger');

class PDFGenerator {
  static async generateInvoice(shop, orderId, invoiceId) {
    try {
      const order = await docClient.send(new GetCommand({
        TableName: TABLES.ORDERS,
        Key: {
          PK: `client#${shop}`,
          SK: `order#${orderId}`
        }
      }));

      if (!order.Item) {
        throw new Error('Order not found');
      }

      const orderData = order.Item;
      const doc = new PDFDocument({ margin: 50 });
      const buffers = [];

      doc.on('data', buffers.push.bind(buffers));
      
      const pdfPromise = new Promise((resolve) => {
        doc.on('end', () => {
          const pdfBuffer = Buffer.concat(buffers);
          resolve(pdfBuffer);
        });
      });

      this.addInvoiceHeader(doc, shop, invoiceId);
      this.addOrderDetails(doc, orderData);
      this.addBillingShipping(doc, orderData);
      this.addItemsTable(doc, orderData.order_items);
      this.addGSTSummary(doc, orderData);
      this.addFooter(doc);

      doc.end();
      
      const pdfBuffer = await pdfPromise;
      const fileName = `invoice-${invoiceId}.pdf`;
      
      return await storageService.uploadFile(pdfBuffer, fileName, 'application/pdf');
    } catch (error) {
      logger.error('Invoice generation failed:', error);
      throw error;
    }
  }

  static async generateShippingReceipt(shop, orderId, receiptId) {
    try {
      const order = await docClient.send(new GetCommand({
        TableName: TABLES.ORDERS,
        Key: {
          PK: `client#${shop}`,
          SK: `order#${orderId}`
        }
      }));

      if (!order.Item) {
        throw new Error('Order not found');
      }

      const orderData = order.Item;
      const doc = new PDFDocument({ margin: 50 });
      const buffers = [];

      doc.on('data', buffers.push.bind(buffers));
      
      const pdfPromise = new Promise((resolve) => {
        doc.on('end', () => {
          const pdfBuffer = Buffer.concat(buffers);
          resolve(pdfBuffer);
        });
      });

      this.addShippingHeader(doc, shop, receiptId);
      this.addOrderDetails(doc, orderData);
      this.addShippingAddress(doc, orderData);
      this.addShippingItems(doc, orderData.order_items);
      this.addShippingFooter(doc);

      doc.end();
      
      const pdfBuffer = await pdfPromise;
      const fileName = `shipping-receipt-${receiptId}.pdf`;
      
      return await storageService.uploadFile(pdfBuffer, fileName, 'application/pdf');
    } catch (error) {
      logger.error('Shipping receipt generation failed:', error);
      throw error;
    }
  }

  static addInvoiceHeader(doc, shop, invoiceId) {
    doc.fontSize(20).text('TAX INVOICE', 50, 50, { align: 'center' });
    doc.fontSize(12);
    
    doc.text(`Invoice No: INV-${invoiceId}`, 50, 100);
    doc.text(`Date: ${new Date().toLocaleDateString('en-IN')}`, 50, 115);
    doc.text(`Shop: ${shop}`, 50, 130);
    
    doc.moveTo(50, 150).lineTo(550, 150).stroke();
  }

  static addShippingHeader(doc, shop, receiptId) {
    doc.fontSize(20).text('SHIPPING RECEIPT', 50, 50, { align: 'center' });
    doc.fontSize(12);
    
    doc.text(`Receipt No: SHP-${receiptId}`, 50, 100);
    doc.text(`Date: ${new Date().toLocaleDateString('en-IN')}`, 50, 115);
    doc.text(`Shop: ${shop}`, 50, 130);
    
    doc.moveTo(50, 150).lineTo(550, 150).stroke();
  }

  static addOrderDetails(doc, order) {
    let y = 170;
    
    doc.fontSize(14).text('Order Details', 50, y);
    y += 20;
    
    doc.fontSize(10);
    doc.text(`Order ID: ${order.order_id}`, 50, y);
    doc.text(`Order Date: ${new Date(order.order_date).toLocaleDateString('en-IN')}`, 300, y);
    y += 15;
    
    doc.text(`Customer: ${order.customer_name}`, 50, y);
    doc.text(`Email: ${order.customer_email}`, 300, y);
    y += 15;
    
    doc.text(`Status: ${order.fulfillment_status}`, 50, y);
    doc.text(`Currency: ${order.currency}`, 300, y);
    
    return y + 30;
  }

  static addBillingShipping(doc, order) {
    let y = 270;
    
    doc.fontSize(12).text('Billing Address', 50, y);
    doc.fontSize(12).text('Shipping Address', 300, y);
    y += 20;
    
    doc.fontSize(10);
    const billing = order.billing_address || {};
    const shipping = order.shipping_address || {};
    
    const billingLines = [
      billing.first_name + ' ' + billing.last_name,
      billing.address1,
      billing.address2,
      billing.city + ', ' + billing.province,
      billing.zip + ', ' + billing.country
    ].filter(Boolean);
    
    const shippingLines = [
      shipping.first_name + ' ' + shipping.last_name,
      shipping.address1,
      shipping.address2,
      shipping.city + ', ' + shipping.province,
      shipping.zip + ', ' + shipping.country
    ].filter(Boolean);
    
    billingLines.forEach(line => {
      doc.text(line, 50, y);
      y += 12;
    });
    
    let shippingY = 290;
    shippingLines.forEach(line => {
      doc.text(line, 300, shippingY);
      shippingY += 12;
    });
    
    return Math.max(y, shippingY) + 20;
  }

  static addShippingAddress(doc, order) {
    let y = 270;
    
    doc.fontSize(12).text('Ship To:', 50, y);
    y += 20;
    
    doc.fontSize(10);
    const shipping = order.shipping_address || {};
    
    const shippingLines = [
      shipping.first_name + ' ' + shipping.last_name,
      shipping.address1,
      shipping.address2,
      shipping.city + ', ' + shipping.province,
      shipping.zip + ', ' + shipping.country
    ].filter(Boolean);
    
    shippingLines.forEach(line => {
      doc.text(line, 50, y);
      y += 12;
    });
    
    return y + 20;
  }

  static addItemsTable(doc, items) {
    let y = 380;
    
    doc.fontSize(12).text('Items', 50, y);
    y += 20;
    
    const tableHeaders = ['Item', 'Qty', 'Rate', 'Amount', 'GST%', 'CGST', 'SGST', 'IGST', 'Total'];
    const columnWidths = [150, 40, 60, 60, 40, 50, 50, 50, 60];
    let x = 50;
    
    doc.fontSize(9);
    tableHeaders.forEach((header, i) => {
      doc.text(header, x, y, { width: columnWidths[i], align: 'left' });
      x += columnWidths[i];
    });
    
    y += 15;
    doc.moveTo(50, y).lineTo(550, y).stroke();
    y += 10;
    
    items.forEach(item => {
      x = 50;
      const rowData = [
        item.title || item.name,
        item.quantity.toString(),
        item.price.toFixed(2),
        item.taxable_amount.toFixed(2),
        (item.gst_rate || 0).toString() + '%',
        item.cgst_amount.toFixed(2),
        item.sgst_amount.toFixed(2),
        item.igst_amount.toFixed(2),
        item.total_amount.toFixed(2)
      ];
      
      rowData.forEach((data, i) => {
        doc.text(data, x, y, { width: columnWidths[i], align: i > 0 ? 'right' : 'left' });
        x += columnWidths[i];
      });
      
      y += 20;
      
      if (y > 700) {
        doc.addPage();
        y = 50;
      }
    });
    
    return y + 20;
  }

  static addShippingItems(doc, items) {
    let y = 380;
    
    doc.fontSize(12).text('Items to Ship', 50, y);
    y += 20;
    
    const tableHeaders = ['Item', 'SKU', 'Quantity'];
    const columnWidths = [250, 150, 100];
    let x = 50;
    
    doc.fontSize(10);
    tableHeaders.forEach((header, i) => {
      doc.text(header, x, y, { width: columnWidths[i], align: 'left' });
      x += columnWidths[i];
    });
    
    y += 15;
    doc.moveTo(50, y).lineTo(550, y).stroke();
    y += 10;
    
    items.forEach(item => {
      x = 50;
      const rowData = [
        item.title || item.name,
        item.sku || 'N/A',
        item.quantity.toString()
      ];
      
      rowData.forEach((data, i) => {
        doc.text(data, x, y, { width: columnWidths[i], align: 'left' });
        x += columnWidths[i];
      });
      
      y += 20;
    });
    
    return y + 20;
  }

  static addGSTSummary(doc, order) {
    let y = doc.y + 30;
    
    doc.fontSize(12).text('Tax Summary', 350, y);
    y += 20;
    
    doc.fontSize(10);
    doc.text(`Taxable Amount: ${order.currency} ${(order.total_price || 0).toFixed(2)}`, 350, y);
    y += 15;
    
    if (order.cgst_amount > 0) {
      doc.text(`CGST: ${order.currency} ${order.cgst_amount.toFixed(2)}`, 350, y);
      y += 12;
      doc.text(`SGST: ${order.currency} ${order.sgst_amount.toFixed(2)}`, 350, y);
      y += 12;
    }
    
    if (order.igst_amount > 0) {
      doc.text(`IGST: ${order.currency} ${order.igst_amount.toFixed(2)}`, 350, y);
      y += 12;
    }
    
    doc.moveTo(350, y + 5).lineTo(550, y + 5).stroke();
    y += 15;
    
    doc.fontSize(12);
    doc.text(`Total Amount: ${order.currency} ${(order.total_invoice_value || 0).toFixed(2)}`, 350, y);
  }

  static addFooter(doc) {
    const y = 750;
    
    doc.fontSize(8);
    doc.text('This is a computer generated invoice and does not require signature.', 50, y, { align: 'center' });
    doc.text('For any queries, please contact support.', 50, y + 15, { align: 'center' });
  }

  static addShippingFooter(doc) {
    const y = 750;
    
    doc.fontSize(8);
    doc.text('This is a computer generated shipping receipt.', 50, y, { align: 'center' });
    doc.text('Please verify items before accepting delivery.', 50, y + 15, { align: 'center' });
  }
}

module.exports = {
  generateInvoice: PDFGenerator.generateInvoice.bind(PDFGenerator),
  generateShippingReceipt: PDFGenerator.generateShippingReceipt.bind(PDFGenerator)
};