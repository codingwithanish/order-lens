# Shopify Multi-Tenant Invoice & GST Application - Technical Specification

## 1. Overview

This application is a **multi-tenant Shopify app** providing:

- Automated invoice and shipping receipt generation after order delivery  
- Product-level storage for order details and tax calculations  
- GST-compliant reporting (PDF/CSV/Excel) for accountants and CAs  
- Consolidated GST reports with ability to fetch previously generated reports  
- Multi-client support (multiple Shopify stores can install the app)  

**Tech Stack:**

- Frontend: Next.js (React-based)  
- Backend: Node.js (Express/Koa)  
- Database: DynamoDB (NoSQL, fully managed)  
- Document Storage: MinIO or AWS S3  
- Authentication: OAuth 2.0 for Shopify  
- PDF/Excel Generation: Node.js libraries (PDFKit, exceljs)  
- Deployment: Dockerized, cloud-ready  

---

## 2. Architecture Overview

**Flow:**

1. Shopify Store Installation → OAuth flow → `/auth/callback` → access token stored in DynamoDB  
2. Webhooks Setup: Orders/create, Orders/fulfilled, Customers/create  
3. Data Storage: Orders, order items, invoices, shipping receipts, GST reports in DynamoDB  
4. Document Storage: PDFs/Excel reports in MinIO/S3, URL references stored in DynamoDB  
5. Frontend: Embedded in Shopify via iframe, fetches data from backend via REST APIs  
6. Backend: Handles REST APIs, PDF/Excel generation, GST calculations, webhook processing  

**Diagram (simplified):**

```
Shopify Store
   │
   │ Install App / OAuth
   ▼
Your App Backend (Node.js)
   │
   ├─ Handles OAuth /auth/callback
   ├─ Receives Webhooks (orders/create, orders/fulfilled)
   ├─ Processes orders, generates invoices & receipts
   ├─ Generates GST reports (PDF/Excel)
   │
   ▼
Database (DynamoDB)
   ├─ Clients, Orders, Order_Items, Invoices, Shipping_Receipts, GST_Reports
   │
   ▼
Document Storage (MinIO / S3)
   │
   ▼
Frontend (Next.js, embedded in Shopify)
   ├─ Displays orders, invoices, receipts
   ├─ Allows GST report download / email
```

---

## 3. DynamoDB Data Model

### 3.1 Clients Table

| Attribute       | Type     | Notes |
|-----------------|---------|-------|
| PK              | `client#{shop_domain}` | Partition key |
| SK              | `meta`  | Sort key for single row |
| shop_domain     | String  | Shopify store domain |
| access_token    | String  | OAuth access token (encrypted) |
| plan_type       | String  | basic, standard, premium |
| created_at      | String (ISO 8601) | Timestamp |
| updated_at      | String (ISO 8601) | Timestamp |

### 3.2 Orders Table

| Attribute       | Type      | Notes |
|-----------------|----------|------|
| PK              | `client#{shop_domain}` | Partition key |
| SK              | `order#{shopify_order_id}` | Sort key |
| order_id        | String   | Internal order ID |
| customer_id     | String   | Customer ID |
| customer_name   | String   | Full name |
| customer_email  | String   | Email |
| total_price     | Number   | Total amount |
| currency        | String   | Currency code |
| fulfillment_status | String | Fulfilled, pending, etc. |
| invoice_ref     | String   | Reference to Invoice PDF in S3/MinIO |
| shipping_ref    | String   | Reference to Shipping PDF |
| cgst_amount     | Number   | CGST total |
| sgst_amount     | Number   | SGST total |
| igst_amount     | Number   | IGST total |
| total_invoice_value | Number | Total including taxes |
| order_items     | List<Map> | List of products with SKU, qty, price, GST details |
| created_at      | String   | Timestamp |
| updated_at      | String   | Timestamp |

### 3.3 Invoices Table

| Attribute       | Type     | Notes |
|-----------------|---------|------|
| PK              | `client#{shop_domain}` | Partition key |
| SK              | `invoice#{invoice_id}` | Sort key |
| order_id        | String  | Reference to order |
| pdf_url         | String  | S3/MinIO PDF location |
| generated_at    | String  | Timestamp |
| emailed         | Boolean | If emailed to customer |
| printed         | Boolean | If printed for shipping |

### 3.4 Shipping Receipts Table

| Attribute       | Type     | Notes |
|-----------------|---------|------|
| PK              | `client#{shop_domain}` | Partition key |
| SK              | `receipt#{receipt_id}` | Sort key |
| order_id        | String  | Reference to order |
| pdf_url         | String  | S3/MinIO PDF location |
| generated_at    | String  | Timestamp |
| printed         | Boolean | Flag if printed |

### 3.5 GST Reports Table

| Attribute       | Type      | Notes |
|-----------------|----------|------|
| PK              | `client#{shop_domain}` | Partition key |
| SK              | `report#{report_id}` | Sort key |
| start_date      | String   | Reporting period start |
| end_date        | String   | Reporting period end |
| total_invoices  | Number   | Count of invoices in period |
| total_taxable   | Number   | Sum of taxable values |
| cgst_total      | Number   | Sum of CGST |
| sgst_total      | Number   | Sum of SGST |
| igst_total      | Number   | Sum of IGST |
| pdf_url         | String   | PDF location in S3/MinIO |
| excel_url       | String   | Excel/CSV location |
| generated_at    | String   | Timestamp |

---

## 4. REST APIs

### 4.1 Authentication / OAuth

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/auth` | GET | Start OAuth flow |
| `/auth/callback` | GET | Receive temporary code from Shopify, generate access token, register client in DynamoDB |

### 4.2 Orders / Order Items

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/orders` | GET | List orders for client (filter by date) |
| `/api/orders/{orderId}` | GET | Fetch order details including order_items |
| `/api/orders/{orderId}/invoice` | GET | Fetch invoice PDF/URL |
| `/api/orders/{orderId}/shipping-receipt` | GET | Fetch shipping receipt PDF/URL |

### 4.3 Invoices

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/invoices` | GET | List all invoices for a client |
| `/api/invoices/{invoiceId}` | GET | Fetch invoice PDF/URL |
| `/api/invoices/generate` | POST | Generate invoice PDF for order |
| `/api/invoices/email` | POST | Email invoice to customer |

### 4.4 Shipping Receipts

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/shipping-receipts` | GET | List shipping receipts |
| `/api/shipping-receipts/{receiptId}` | GET | Fetch shipping receipt PDF/URL |
| `/api/shipping-receipts/generate` | POST | Generate shipping receipt PDF |
| `/api/shipping-receipts/print` | POST | Trigger printing |

### 4.5 GST Reports

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/gst-reports` | GET | List GST reports |
| `/api/gst-reports/{reportId}` | GET | Fetch PDF/Excel report |
| `/api/gst-reports/generate` | POST | Generate GST report for a date range |

### 4.6 Webhooks (Shopify)

| Endpoint | Description |
|----------|-------------|
| `/webhooks/orders/create` | Triggered when a new order is created |
| `/webhooks/orders/fulfilled` | Triggered when order is delivered |
| `/webhooks/orders/cancelled` | Triggered when order is cancelled |
| `/webhooks/customers/create` | Optional: capture customer GSTIN |

---

## 5. Document Storage

- Storage: MinIO (S3-compatible) or AWS S3  
- Documents: PDF invoices, shipping receipts, Excel/CSV GST reports  
- Access: Store URL in DynamoDB for each record  
- Security: Signed URLs for temporary access  

---

## 6. Multi-Tenant Considerations

- Partition key: `client#{shop_domain}` ensures data isolation  
- Plan limits (basic/premium) can restrict:  
  - Max invoices per month  
  - GST report generation  
- Client-specific data is fully separated  

---

## 7. Backend Services

- OAuth flow and client registration  
- Shopify webhooks processing  
- DynamoDB CRUD for orders, invoices, GST reports  
- PDF/Excel generation and upload to S3/MinIO  
- REST APIs for frontend  
- GST calculations (CGST, SGST, IGST)  

---

## 8. Frontend (Next.js)

- Embedded inside Shopify via iframe  
- Pages:  
  - Dashboard (orders summary, invoice count)  
  - Orders (list, view, generate invoice/receipt)  
  - Invoices (list, download, email)  
  - Shipping Receipts (list, print, download)  
  - GST Reports (generate, download PDF/Excel)  
- API calls go to Node.js backend  

---

## 9. Security

- Encrypt access tokens in DynamoDB  
- HTTPS for all endpoints  
- Webhook verification (HMAC)  
- Signed URLs for document downloads  