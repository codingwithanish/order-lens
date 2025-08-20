export interface Order {
  PK: string;
  SK: string;
  order_id: string;
  customer_id?: string;
  customer_name?: string;
  customer_email?: string;
  billing_address?: Address;
  shipping_address?: Address;
  total_price: number;
  currency: string;
  fulfillment_status: 'pending' | 'fulfilled' | 'cancelled';
  financial_status?: string;
  order_items: OrderItem[];
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  total_invoice_value: number;
  order_date: string;
  created_at: string;
  updated_at: string;
  invoice_ref?: string;
  shipping_ref?: string;
}

export interface OrderItem {
  id: string;
  variant_id?: string;
  product_id?: string;
  title: string;
  name?: string;
  sku?: string;
  quantity: number;
  price: number;
  gst_rate: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  total_tax: number;
  taxable_amount: number;
  total_amount: number;
}

export interface Address {
  first_name?: string;
  last_name?: string;
  address1?: string;
  address2?: string;
  city?: string;
  province?: string;
  province_code?: string;
  zip?: string;
  country?: string;
}

export interface Invoice {
  PK: string;
  SK: string;
  order_id: string;
  pdf_url: string;
  generated_at: string;
  emailed: boolean;
  printed?: boolean;
}

export interface ShippingReceipt {
  PK: string;
  SK: string;
  order_id: string;
  pdf_url: string;
  generated_at: string;
  printed: boolean;
}

export interface GSTReport {
  PK: string;
  SK: string;
  start_date: string;
  end_date: string;
  total_invoices: number;
  total_taxable: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  pdf_url?: string;
  excel_url?: string;
  generated_at: string;
}

export interface GSTSummary {
  period: {
    start_date: string;
    end_date: string;
  };
  summary: {
    total_invoices: number;
    total_taxable_amount: number;
    total_cgst: number;
    total_sgst: number;
    total_igst: number;
    grand_total: number;
  };
}

export interface ApiResponse<T> {
  data?: T;
  error?: string;
  count?: number;
  next_key?: string;
}

export interface OrdersResponse {
  orders: Order[];
  count: number;
  next_key?: string;
}

export interface InvoicesResponse {
  invoices: Invoice[];
  count: number;
  next_key?: string;
}

export interface ShippingReceiptsResponse {
  shipping_receipts: ShippingReceipt[];
  count: number;
  next_key?: string;
}

export interface GSTReportsResponse {
  gst_reports: GSTReport[];
  count: number;
  next_key?: string;
}