const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');
const storageService = require('../config/storage');
const { logger } = require('../utils/logger');

class ReportGenerator {
  static async generateGSTReport(shop, reportId, reportData, format = 'both') {
    try {
      const results = {};
      
      if (format === 'pdf' || format === 'both') {
        const pdfBuffer = await this.generatePDFReport(reportData);
        const pdfFileName = `gst-report-${reportId}.pdf`;
        results.pdf = await storageService.uploadFile(pdfBuffer, pdfFileName, 'application/pdf');
      }
      
      if (format === 'excel' || format === 'both') {
        const excelBuffer = await this.generateExcelReport(reportData);
        const excelFileName = `gst-report-${reportId}.xlsx`;
        results.excel = await storageService.uploadFile(excelBuffer, excelFileName, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      }
      
      return results;
    } catch (error) {
      logger.error('GST report generation failed:', error);
      throw error;
    }
  }

  static async generatePDFReport(reportData) {
    return new Promise((resolve) => {
      const doc = new PDFDocument({ margin: 50 });
      const buffers = [];

      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => {
        const pdfBuffer = Buffer.concat(buffers);
        resolve(pdfBuffer);
      });

      this.addReportHeader(doc, reportData);
      this.addSummarySection(doc, reportData.summary);
      this.addDetailedTable(doc, reportData.data);
      this.addReportFooter(doc);

      doc.end();
    });
  }

  static async generateExcelReport(reportData) {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('GST Report');

    worksheet.columns = [
      { header: 'Order ID', key: 'order_id', width: 15 },
      { header: 'Order Date', key: 'order_date', width: 15 },
      { header: 'Customer Name', key: 'customer_name', width: 25 },
      { header: 'Taxable Amount', key: 'taxable_amount', width: 15 },
      { header: 'CGST Amount', key: 'cgst_amount', width: 15 },
      { header: 'SGST Amount', key: 'sgst_amount', width: 15 },
      { header: 'IGST Amount', key: 'igst_amount', width: 15 },
      { header: 'Total Amount', key: 'total_amount', width: 15 }
    ];

    worksheet.addRow({
      order_id: 'GST REPORT',
      order_date: `Period: ${reportData.period.start_date} to ${reportData.period.end_date}`,
      customer_name: '',
      taxable_amount: '',
      cgst_amount: '',
      sgst_amount: '',
      igst_amount: '',
      total_amount: ''
    });

    worksheet.addRow({});

    worksheet.addRow({
      order_id: 'SUMMARY',
      order_date: '',
      customer_name: '',
      taxable_amount: '',
      cgst_amount: '',
      sgst_amount: '',
      igst_amount: '',
      total_amount: ''
    });

    worksheet.addRow({
      order_id: 'Total Invoices',
      order_date: reportData.summary.total_invoices,
      customer_name: '',
      taxable_amount: reportData.summary.total_taxable_amount,
      cgst_amount: reportData.summary.total_cgst,
      sgst_amount: reportData.summary.total_sgst,
      igst_amount: reportData.summary.total_igst,
      total_amount: reportData.summary.grand_total
    });

    worksheet.addRow({});
    worksheet.addRow({});

    const headerRow = worksheet.addRow([
      'Order ID', 'Order Date', 'Customer Name', 'Taxable Amount', 
      'CGST Amount', 'SGST Amount', 'IGST Amount', 'Total Amount'
    ]);

    headerRow.eachCell(cell => {
      cell.font = { bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E0E0' } };
    });

    reportData.data.forEach(row => {
      worksheet.addRow({
        order_id: row.order_id,
        order_date: new Date(row.order_date).toLocaleDateString('en-IN'),
        customer_name: row.customer_name,
        taxable_amount: row.taxable_amount,
        cgst_amount: row.cgst_amount,
        sgst_amount: row.sgst_amount,
        igst_amount: row.igst_amount,
        total_amount: row.total_amount
      });
    });

    const buffer = await workbook.xlsx.writeBuffer();
    return buffer;
  }

  static addReportHeader(doc, reportData) {
    doc.fontSize(20).text('GST REPORT', 50, 50, { align: 'center' });
    doc.fontSize(12);
    
    doc.text(`Period: ${new Date(reportData.period.start_date).toLocaleDateString('en-IN')} to ${new Date(reportData.period.end_date).toLocaleDateString('en-IN')}`, 50, 100, { align: 'center' });
    doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')} ${new Date().toLocaleTimeString('en-IN')}`, 50, 115, { align: 'center' });
    
    doc.moveTo(50, 140).lineTo(550, 140).stroke();
  }

  static addSummarySection(doc, summary) {
    let y = 160;
    
    doc.fontSize(14).text('Summary', 50, y);
    y += 25;
    
    doc.fontSize(11);
    
    const summaryData = [
      ['Total Invoices', summary.total_invoices.toString()],
      ['Total Taxable Amount', `₹ ${summary.total_taxable_amount.toFixed(2)}`],
      ['Total CGST', `₹ ${summary.total_cgst.toFixed(2)}`],
      ['Total SGST', `₹ ${summary.total_sgst.toFixed(2)}`],
      ['Total IGST', `₹ ${summary.total_igst.toFixed(2)}`],
      ['Grand Total', `₹ ${summary.grand_total.toFixed(2)}`]
    ];
    
    summaryData.forEach(([label, value]) => {
      doc.text(label, 50, y);
      doc.text(value, 250, y);
      y += 20;
    });
    
    doc.moveTo(50, y + 10).lineTo(550, y + 10).stroke();
    return y + 30;
  }

  static addDetailedTable(doc, data) {
    let y = 320;
    
    doc.fontSize(14).text('Detailed Breakdown', 50, y);
    y += 25;
    
    const headers = ['Order ID', 'Date', 'Customer', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total'];
    const columnWidths = [80, 70, 120, 60, 50, 50, 50, 60];
    
    let x = 50;
    doc.fontSize(9);
    headers.forEach((header, i) => {
      doc.text(header, x, y, { width: columnWidths[i], align: 'center' });
      x += columnWidths[i];
    });
    
    y += 15;
    doc.moveTo(50, y).lineTo(550, y).stroke();
    y += 10;
    
    data.forEach(row => {
      if (y > 700) {
        doc.addPage();
        y = 50;
      }
      
      x = 50;
      const rowData = [
        row.order_id,
        new Date(row.order_date).toLocaleDateString('en-IN'),
        row.customer_name.substring(0, 15),
        row.taxable_amount.toFixed(2),
        row.cgst_amount.toFixed(2),
        row.sgst_amount.toFixed(2),
        row.igst_amount.toFixed(2),
        row.total_amount.toFixed(2)
      ];
      
      rowData.forEach((data, i) => {
        const align = i > 2 ? 'right' : 'left';
        doc.text(data, x, y, { width: columnWidths[i], align });
        x += columnWidths[i];
      });
      
      y += 15;
    });
    
    return y;
  }

  static addReportFooter(doc) {
    const y = 750;
    
    doc.fontSize(8);
    doc.text('This is a computer generated GST report.', 50, y, { align: 'center' });
    doc.text('Please verify all details before filing returns.', 50, y + 15, { align: 'center' });
  }
}

module.exports = {
  generateGSTReport: ReportGenerator.generateGSTReport.bind(ReportGenerator)
};