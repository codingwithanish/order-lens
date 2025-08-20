import axios from 'axios';
import type {
  Order,
  OrdersResponse,
  Invoice,
  InvoicesResponse,
  ShippingReceipt,
  ShippingReceiptsResponse,
  GSTReport,
  GSTReportsResponse,
  GSTSummary
} from '../types';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000';

const api = axios.create({
  baseURL: BACKEND_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Orders API
export const ordersApi = {
  getOrders: (params?: {
    limit?: number;
    status?: string;
    start_date?: string;
    end_date?: string;
    last_key?: string;
  }): Promise<OrdersResponse> =>
    api.get('/api/orders', { params }).then(res => res.data),

  getOrder: (orderId: string): Promise<Order> =>
    api.get(`/api/orders/${orderId}`).then(res => res.data),

  getOrderInvoice: (orderId: string) =>
    api.get(`/api/orders/${orderId}/invoice`).then(res => res.data),

  getOrderShippingReceipt: (orderId: string) =>
    api.get(`/api/orders/${orderId}/shipping-receipt`).then(res => res.data)
};

// Invoices API
export const invoicesApi = {
  getInvoices: (params?: { limit?: number; last_key?: string }): Promise<InvoicesResponse> =>
    api.get('/api/invoices', { params }).then(res => res.data),

  getInvoice: (invoiceId: string): Promise<Invoice> =>
    api.get(`/api/invoices/${invoiceId}`).then(res => res.data),

  generateInvoice: (data: { order_id: string }) =>
    api.post('/api/invoices/generate', data).then(res => res.data),

  emailInvoice: (data: { invoice_id?: string; order_id?: string; recipient_email?: string }) =>
    api.post('/api/invoices/email', data).then(res => res.data)
};

// Shipping Receipts API
export const shippingReceiptsApi = {
  getShippingReceipts: (params?: { limit?: number; last_key?: string }): Promise<ShippingReceiptsResponse> =>
    api.get('/api/shipping-receipts', { params }).then(res => res.data),

  getShippingReceipt: (receiptId: string): Promise<ShippingReceipt> =>
    api.get(`/api/shipping-receipts/${receiptId}`).then(res => res.data),

  generateShippingReceipt: (data: { order_id: string }) =>
    api.post('/api/shipping-receipts/generate', data).then(res => res.data),

  printShippingReceipt: (data: { receipt_id: string }) =>
    api.post('/api/shipping-receipts/print', data).then(res => res.data)
};

// GST Reports API
export const gstReportsApi = {
  getGSTReports: (params?: { limit?: number; last_key?: string }): Promise<GSTReportsResponse> =>
    api.get('/api/gst-reports', { params }).then(res => res.data),

  getGSTReport: (reportId: string): Promise<GSTReport> =>
    api.get(`/api/gst-reports/${reportId}`).then(res => res.data),

  generateGSTReport: (data: { start_date: string; end_date: string; format?: string }) =>
    api.post('/api/gst-reports/generate', data).then(res => res.data),

  getGSTSummary: (period: 'monthly' | 'quarterly' | 'yearly'): Promise<GSTSummary> =>
    api.get(`/api/gst-reports/summary/${period}`).then(res => res.data)
};

export default api;