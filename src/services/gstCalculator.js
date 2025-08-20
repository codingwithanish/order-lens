const DEFAULT_CGST_RATE = parseFloat(process.env.DEFAULT_CGST_RATE) || 9;
const DEFAULT_SGST_RATE = parseFloat(process.env.DEFAULT_SGST_RATE) || 9;
const DEFAULT_IGST_RATE = parseFloat(process.env.DEFAULT_IGST_RATE) || 18;

class GSTCalculator {
  static calculateGST(amount, gstRate = 18, isInterState = false) {
    const taxableAmount = amount;
    
    if (isInterState) {
      const igstAmount = (taxableAmount * (gstRate || DEFAULT_IGST_RATE)) / 100;
      return {
        cgst_amount: 0,
        sgst_amount: 0,
        igst_amount: parseFloat(igstAmount.toFixed(2)),
        total_tax: parseFloat(igstAmount.toFixed(2)),
        taxable_amount: parseFloat(taxableAmount.toFixed(2)),
        total_amount: parseFloat((taxableAmount + igstAmount).toFixed(2))
      };
    } else {
      const cgstRate = (gstRate || 18) / 2;
      const sgstRate = (gstRate || 18) / 2;
      
      const cgstAmount = (taxableAmount * cgstRate) / 100;
      const sgstAmount = (taxableAmount * sgstRate) / 100;
      const totalTax = cgstAmount + sgstAmount;
      
      return {
        cgst_amount: parseFloat(cgstAmount.toFixed(2)),
        sgst_amount: parseFloat(sgstAmount.toFixed(2)),
        igst_amount: 0,
        total_tax: parseFloat(totalTax.toFixed(2)),
        taxable_amount: parseFloat(taxableAmount.toFixed(2)),
        total_amount: parseFloat((taxableAmount + totalTax).toFixed(2))
      };
    }
  }

  static calculateOrderGST(orderItems, billingState, shippingState) {
    const isInterState = billingState !== shippingState;
    let totalCGST = 0;
    let totalSGST = 0;
    let totalIGST = 0;
    let totalTaxableAmount = 0;

    const processedItems = orderItems.map(item => {
      const itemAmount = parseFloat(item.price) * parseInt(item.quantity);
      const gstRate = item.gst_rate || 18;
      
      const gstCalculation = this.calculateGST(itemAmount, gstRate, isInterState);
      
      totalCGST += gstCalculation.cgst_amount;
      totalSGST += gstCalculation.sgst_amount;
      totalIGST += gstCalculation.igst_amount;
      totalTaxableAmount += gstCalculation.taxable_amount;

      return {
        ...item,
        ...gstCalculation,
        gst_rate: gstRate
      };
    });

    return {
      items: processedItems,
      summary: {
        total_cgst: parseFloat(totalCGST.toFixed(2)),
        total_sgst: parseFloat(totalSGST.toFixed(2)),
        total_igst: parseFloat(totalIGST.toFixed(2)),
        total_taxable_amount: parseFloat(totalTaxableAmount.toFixed(2)),
        total_tax_amount: parseFloat((totalCGST + totalSGST + totalIGST).toFixed(2)),
        grand_total: parseFloat((totalTaxableAmount + totalCGST + totalSGST + totalIGST).toFixed(2)),
        is_inter_state: isInterState
      }
    };
  }

  static generateGSTReport(orders, startDate, endDate) {
    let totalInvoices = 0;
    let totalTaxableAmount = 0;
    let totalCGST = 0;
    let totalSGST = 0;
    let totalIGST = 0;
    
    const reportData = [];

    orders.forEach(order => {
      if (order.fulfillment_status === 'fulfilled') {
        totalInvoices++;
        totalTaxableAmount += order.total_price || 0;
        totalCGST += order.cgst_amount || 0;
        totalSGST += order.sgst_amount || 0;
        totalIGST += order.igst_amount || 0;

        reportData.push({
          order_id: order.order_id,
          order_date: order.created_at,
          customer_name: order.customer_name,
          taxable_amount: order.total_price || 0,
          cgst_amount: order.cgst_amount || 0,
          sgst_amount: order.sgst_amount || 0,
          igst_amount: order.igst_amount || 0,
          total_amount: order.total_invoice_value || 0
        });
      }
    });

    return {
      period: {
        start_date: startDate,
        end_date: endDate
      },
      summary: {
        total_invoices: totalInvoices,
        total_taxable_amount: parseFloat(totalTaxableAmount.toFixed(2)),
        total_cgst: parseFloat(totalCGST.toFixed(2)),
        total_sgst: parseFloat(totalSGST.toFixed(2)),
        total_igst: parseFloat(totalIGST.toFixed(2)),
        grand_total: parseFloat((totalTaxableAmount + totalCGST + totalSGST + totalIGST).toFixed(2))
      },
      data: reportData
    };
  }
}

module.exports = GSTCalculator;