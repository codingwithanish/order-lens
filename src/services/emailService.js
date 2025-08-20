const nodemailer = require('nodemailer');
const { logger } = require('../utils/logger');

class EmailService {
  constructor() {
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT,
      secure: process.env.SMTP_PORT == 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }

  async sendEmail({ to, subject, text, html, attachments = [] }) {
    try {
      const mailOptions = {
        from: process.env.SMTP_USER,
        to,
        subject,
        text,
        html,
        attachments
      };

      const result = await this.transporter.sendMail(mailOptions);
      logger.info(`Email sent successfully to ${to}`, { messageId: result.messageId });
      
      return result;
    } catch (error) {
      logger.error('Email sending failed:', error);
      throw error;
    }
  }

  async sendInvoiceEmail(customerEmail, orderData, invoiceUrl) {
    const subject = `Invoice for Order #${orderData.order_id}`;
    const html = `
      <h2>Invoice for Your Order</h2>
      <p>Dear ${orderData.customer_name},</p>
      <p>Thank you for your order. Please find your invoice attached.</p>
      
      <h3>Order Details:</h3>
      <ul>
        <li>Order ID: ${orderData.order_id}</li>
        <li>Order Date: ${new Date(orderData.order_date).toLocaleDateString('en-IN')}</li>
        <li>Total Amount: ${orderData.currency} ${orderData.total_invoice_value}</li>
      </ul>
      
      <p>You can also download your invoice from: <a href="${invoiceUrl}">Download Invoice</a></p>
      
      <p>Best regards,<br>Order Lens Team</p>
    `;

    return await this.sendEmail({
      to: customerEmail,
      subject,
      html,
      attachments: [{
        filename: `invoice-${orderData.order_id}.pdf`,
        path: invoiceUrl
      }]
    });
  }

  async sendGSTReportEmail(recipientEmail, reportData, reportUrls) {
    const subject = `GST Report - ${reportData.period.start_date} to ${reportData.period.end_date}`;
    const html = `
      <h2>GST Report</h2>
      <p>Dear User,</p>
      <p>Please find your GST report for the period ${reportData.period.start_date} to ${reportData.period.end_date}.</p>
      
      <h3>Report Summary:</h3>
      <ul>
        <li>Total Invoices: ${reportData.summary.total_invoices}</li>
        <li>Total Taxable Amount: ₹ ${reportData.summary.total_taxable_amount}</li>
        <li>Total CGST: ₹ ${reportData.summary.total_cgst}</li>
        <li>Total SGST: ₹ ${reportData.summary.total_sgst}</li>
        <li>Total IGST: ₹ ${reportData.summary.total_igst}</li>
        <li>Grand Total: ₹ ${reportData.summary.grand_total}</li>
      </ul>
      
      <p>Download Links:</p>
      <ul>
        ${reportUrls.pdf ? `<li><a href="${reportUrls.pdf}">Download PDF Report</a></li>` : ''}
        ${reportUrls.excel ? `<li><a href="${reportUrls.excel}">Download Excel Report</a></li>` : ''}
      </ul>
      
      <p>Best regards,<br>Order Lens Team</p>
    `;

    const attachments = [];
    if (reportUrls.pdf) {
      attachments.push({
        filename: `gst-report-${reportData.period.start_date}-to-${reportData.period.end_date}.pdf`,
        path: reportUrls.pdf
      });
    }
    if (reportUrls.excel) {
      attachments.push({
        filename: `gst-report-${reportData.period.start_date}-to-${reportData.period.end_date}.xlsx`,
        path: reportUrls.excel
      });
    }

    return await this.sendEmail({
      to: recipientEmail,
      subject,
      html,
      attachments
    });
  }
}

const emailService = new EmailService();

module.exports = {
  sendEmail: emailService.sendEmail.bind(emailService),
  sendInvoiceEmail: emailService.sendInvoiceEmail.bind(emailService),
  sendGSTReportEmail: emailService.sendGSTReportEmail.bind(emailService)
};