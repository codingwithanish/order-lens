/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  trailingSlash: true,
  images: {
    unoptimized: true
  },
  assetPrefix: process.env.NODE_ENV === 'production' ? '/static' : '',
  env: {
    SHOPIFY_API_KEY: process.env.SHOPIFY_API_KEY || 'your_shopify_api_key',
    BACKEND_URL: process.env.BACKEND_URL || 'http://localhost:3000'
  }
}

module.exports = nextConfig