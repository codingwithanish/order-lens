# Order Lens - Shopify Multi-Tenant Invoice & GST Application

A comprehensive Shopify application for automated invoice generation and GST-compliant reporting for multiple stores.

## 🚀 Features

- **Multi-tenant Architecture**: Support for multiple Shopify stores
- **Automated Invoice Generation**: Generate invoices automatically after order fulfillment
- **Shipping Receipts**: Create shipping receipts for fulfilled orders
- **GST-Compliant Reporting**: Generate PDF/Excel reports with CGST, SGST, and IGST calculations
- **Document Storage**: Secure storage using MinIO or AWS S3
- **Email Integration**: Send invoices directly to customers
- **Real-time Webhooks**: Process orders in real-time via Shopify webhooks
- **Professional Dashboard**: View orders, invoices, and GST summaries

## 📋 Prerequisites

- Node.js 18+ 
- Docker & Docker Compose (for local development)
- Shopify App credentials
- MinIO or AWS S3 for document storage
- SMTP credentials for email functionality

## 🛠 Installation

1. **Clone the repository**
   ```bash
   cd order-lens
   ```

2. **Install backend dependencies**
   ```bash
   npm install
   ```

3. **Install frontend dependencies**
   ```bash
   cd frontend && npm install
   ```

4. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   
   Update the `.env` file with your credentials:
   - Shopify API keys and secrets
   - AWS/MinIO credentials
   - SMTP settings
   - JWT secret key

## 🏃‍♂️ Running the Application

### Development Mode

1. **Start the backend server**
   ```bash
   npm run dev
   ```

2. **Start the frontend (optional)**
   ```bash
   npm run frontend:dev
   ```

The backend server will run on `http://localhost:3000`

### Production Mode with Docker

1. **Start all services**
   ```bash
   docker-compose up -d
   ```

This will start:
- Main application on port 3000
- MinIO on port 9000 (console: 9001)
- DynamoDB Local on port 8000

## 📡 API Endpoints

### Authentication
- `GET /auth` - Start OAuth flow
- `GET /auth/callback` - OAuth callback

### Orders
- `GET /api/orders` - List orders
- `GET /api/orders/:orderId` - Get order details
- `GET /api/orders/:orderId/invoice` - Get order invoice
- `GET /api/orders/:orderId/shipping-receipt` - Get shipping receipt

### Invoices
- `GET /api/invoices` - List invoices
- `GET /api/invoices/:invoiceId` - Get invoice details
- `POST /api/invoices/generate` - Generate invoice
- `POST /api/invoices/email` - Email invoice

### Shipping Receipts
- `GET /api/shipping-receipts` - List shipping receipts
- `GET /api/shipping-receipts/:receiptId` - Get receipt details
- `POST /api/shipping-receipts/generate` - Generate receipt

### GST Reports
- `GET /api/gst-reports` - List GST reports
- `GET /api/gst-reports/:reportId` - Get report details
- `POST /api/gst-reports/generate` - Generate GST report
- `GET /api/gst-reports/summary/:period` - Get GST summary

### Webhooks
- `POST /webhooks/orders/create` - Order creation webhook
- `POST /webhooks/orders/fulfilled` - Order fulfillment webhook
- `POST /webhooks/orders/cancelled` - Order cancellation webhook

## 🗄 Database Schema

The application uses DynamoDB with the following tables:

- **Clients**: Store Shopify store authentication data
- **Orders**: Store order details with GST calculations
- **Invoices**: Track generated invoices
- **Shipping Receipts**: Track shipping receipts
- **GST Reports**: Store generated GST reports

## 🔧 Configuration

### Shopify App Setup

1. Create a Shopify app in your Partner Dashboard
2. Set the app URL to your domain
3. Configure OAuth redirect URL: `{your-domain}/auth/callback`
4. Set required scopes: `read_orders,read_products,read_customers,write_orders`
5. Configure webhooks:
   - `orders/create` → `{your-domain}/webhooks/orders/create`
   - `orders/fulfilled` → `{your-domain}/webhooks/orders/fulfilled`
   - `orders/cancelled` → `{your-domain}/webhooks/orders/cancelled`

### Environment Variables

Key environment variables to configure:

```bash
# Shopify Configuration
SHOPIFY_API_KEY=your_api_key
SHOPIFY_API_SECRET=your_api_secret
SHOPIFY_APP_URL=https://your-domain.com

# Storage Configuration
STORAGE_TYPE=minio # or 's3'
MINIO_ENDPOINT=localhost
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin

# Email Configuration
SMTP_HOST=smtp.gmail.com
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password

# Encryption
ENCRYPTION_KEY=your-32-character-key
```

## 🧪 Testing

### Test API Endpoints

```bash
# Test server health
curl http://localhost:3000

# Test authentication (requires shop parameter)
curl "http://localhost:3000/auth?shop=your-shop.myshopify.com"
```

### Generate Test Data

The application will automatically process orders from your connected Shopify stores. For testing:

1. Connect a Shopify store via OAuth
2. Create test orders in Shopify
3. Fulfill orders to trigger invoice generation
4. Access the dashboard to view processed data

## 🔐 Security Features

- **OAuth 2.0** authentication with Shopify
- **Encrypted** access tokens in database
- **HMAC verification** for webhooks
- **Signed URLs** for document downloads
- **Multi-tenant** data isolation

## 📊 GST Compliance

The application handles Indian GST requirements:

- **CGST/SGST**: For intra-state transactions (9% + 9%)
- **IGST**: For inter-state transactions (18%)
- **Professional Reports**: PDF and Excel formats
- **Detailed Breakdowns**: Item-wise GST calculations

## 🚀 Deployment

### Docker Deployment

```bash
# Build and deploy
docker-compose up -d --build

# Scale the application
docker-compose up -d --scale app=3
```

### Cloud Deployment

For AWS deployment:
1. Use AWS ECS or Elastic Beanstalk
2. Configure DynamoDB tables in your AWS account
3. Use AWS S3 for document storage
4. Set up CloudWatch for monitoring

## 📝 Logs

Application logs are stored in:
- `logs/error.log` - Error logs
- `logs/combined.log` - All logs
- Console output in development mode

## 🤝 Support

For issues and support:
1. Check the logs for error details
2. Verify environment variable configuration
3. Ensure Shopify webhooks are properly configured
4. Confirm MinIO/S3 connectivity

## 🔄 Updates

To update the application:

```bash
# Pull latest changes
git pull

# Update dependencies
npm install
cd frontend && npm install

# Restart services
docker-compose restart
```

## ⚡ Performance Tips

- Use AWS S3 instead of MinIO for better performance in production
- Configure DynamoDB with appropriate read/write capacity
- Set up CloudFront for faster document downloads
- Use Redis for session management in multi-instance deployments

---

**Order Lens** - Streamlining GST compliance for Shopify merchants across India 🇮🇳