import { useState } from 'react';
import {
  Page,
  Layout,
  Card,
  Badge,
  Button,
  DataTable,
  Banner,
  Spinner,
  Modal,
  TextField,
  Toast,
  Frame,
  Text,
  Box,
  InlineStack,
  BlockStack
} from '@shopify/polaris';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/router';
import { format } from 'date-fns';
import { ordersApi, invoicesApi, shippingReceiptsApi } from '../../utils/api';
import type { Order, OrderItem } from '../../types';

function OrderDetail() {
  const router = useRouter();
  const { orderId } = router.query as { orderId: string };
  const queryClient = useQueryClient();
  
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailAddress, setEmailAddress] = useState('');
  const [toastActive, setToastActive] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const { data: order, isLoading, error } = useQuery({
    queryKey: ['order', orderId],
    queryFn: () => ordersApi.getOrder(orderId),
    enabled: !!orderId
  });

  const generateInvoiceMutation = useMutation({
    mutationFn: () => invoicesApi.generateInvoice({ order_id: orderId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['order', orderId] });
      showToast('Invoice generated successfully');
    },
    onError: () => {
      showToast('Failed to generate invoice');
    }
  });

  const generateReceiptMutation = useMutation({
    mutationFn: () => shippingReceiptsApi.generateShippingReceipt({ order_id: orderId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['order', orderId] });
      showToast('Shipping receipt generated successfully');
    },
    onError: () => {
      showToast('Failed to generate shipping receipt');
    }
  });

  const emailInvoiceMutation = useMutation({
    mutationFn: () => invoicesApi.emailInvoice({ 
      order_id: orderId,
      recipient_email: emailAddress 
    }),
    onSuccess: () => {
      setEmailModalOpen(false);
      setEmailAddress('');
      showToast('Invoice emailed successfully');
    },
    onError: () => {
      showToast('Failed to email invoice');
    }
  });

  const showToast = (message: string) => {
    setToastMessage(message);
    setToastActive(true);
  };

  if (!orderId) return null;

  if (isLoading) {
    return (
      <Page title="Order Details">
        <Layout>
          <Layout.Section>
            <Card>
              <Box padding="800">
                <InlineStack align="center" gap="400">
                  <Spinner size="large" />
                  <Text as="p" variant="bodyMd" tone="subdued">
                    Loading order details...
                  </Text>
                </InlineStack>
              </Box>
            </Card>
          </Layout.Section>
        </Layout>
      </Page>
    );
  }

  if (error || !order) {
    return (
      <Page title="Order Details">
        <Layout>
          <Layout.Section>
            <Banner tone="critical">
              <p>Order not found or failed to load.</p>
            </Banner>
          </Layout.Section>
        </Layout>
      </Page>
    );
  }

  const getOrderStatusBadge = (status: string) => {
    const statusMap: Record<string, 'success' | 'warning' | 'critical' | 'info'> = {
      fulfilled: 'success',
      pending: 'warning',
      cancelled: 'critical'
    };
    return <Badge tone={statusMap[status] || 'info'}>{status}</Badge>;
  };

  const toast = toastActive ? (
    <Toast
      content={toastMessage}
      onDismiss={() => setToastActive(false)}
    />
  ) : null;

  return (
    <Frame>
      <Page
        title={`Order #${order.order_id}`}
        backAction={{ content: 'Orders', url: '/orders' }}
        primaryAction={{
          content: 'Refresh',
          onAction: () => queryClient.invalidateQueries({ queryKey: ['order', orderId] })
        }}
        secondaryActions={[
          {
            content: 'Generate Invoice',
            onAction: () => generateInvoiceMutation.mutate(),
            disabled: !!order.invoice_ref || order.fulfillment_status !== 'fulfilled',
            loading: generateInvoiceMutation.isPending
          },
          {
            content: 'Generate Receipt',
            onAction: () => generateReceiptMutation.mutate(),
            disabled: !!order.shipping_ref || order.fulfillment_status !== 'fulfilled',
            loading: generateReceiptMutation.isPending
          }
        ]}
      >
        <Layout>
          <Layout.Section variant="oneHalf">
            <Card>
              <Box padding="400">
                <BlockStack gap="400">
                  <Text as="h2" variant="headingMd">Order Information</Text>
                  
                  <BlockStack gap="200">
                    <InlineStack align="space-between">
                      <Text as="p" variant="bodyMd" tone="subdued">Order ID</Text>
                      <Text as="p" variant="bodyMd">{order.order_id}</Text>
                    </InlineStack>
                    
                    <InlineStack align="space-between">
                      <Text as="p" variant="bodyMd" tone="subdued">Status</Text>
                      {getOrderStatusBadge(order.fulfillment_status)}
                    </InlineStack>
                    
                    <InlineStack align="space-between">
                      <Text as="p" variant="bodyMd" tone="subdued">Order Date</Text>
                      <Text as="p" variant="bodyMd">
                        {format(new Date(order.order_date || order.created_at), 'PPP')}
                      </Text>
                    </InlineStack>
                    
                    <InlineStack align="space-between">
                      <Text as="p" variant="bodyMd" tone="subdued">Customer</Text>
                      <Text as="p" variant="bodyMd">{order.customer_name || 'Guest'}</Text>
                    </InlineStack>
                    
                    <InlineStack align="space-between">
                      <Text as="p" variant="bodyMd" tone="subdued">Email</Text>
                      <Text as="p" variant="bodyMd">{order.customer_email || 'N/A'}</Text>
                    </InlineStack>
                    
                    <InlineStack align="space-between">
                      <Text as="p" variant="bodyMd" tone="subdued">Currency</Text>
                      <Text as="p" variant="bodyMd">{order.currency}</Text>
                    </InlineStack>
                  </BlockStack>
                </BlockStack>
              </Box>
            </Card>
            
            <Card>
              <Box padding="400">
                <BlockStack gap="400">
                  <Text as="h2" variant="headingMd">Documents</Text>
                  
                  <BlockStack gap="200">
                    {order.invoice_ref ? (
                      <InlineStack align="space-between">
                        <Text as="p" variant="bodyMd">Invoice</Text>
                        <InlineStack gap="200">
                          <Button url={order.invoice_ref} target="_blank">Download</Button>
                          <Button onClick={() => {
                            setEmailAddress(order.customer_email || '');
                            setEmailModalOpen(true);
                          }}>Email</Button>
                        </InlineStack>
                      </InlineStack>
                    ) : (
                      <InlineStack align="space-between">
                        <Text as="p" variant="bodyMd" tone="subdued">Invoice</Text>
                        <Text as="p" variant="bodyMd" tone="subdued">Not generated</Text>
                      </InlineStack>
                    )}
                    
                    {order.shipping_ref ? (
                      <InlineStack align="space-between">
                        <Text as="p" variant="bodyMd">Shipping Receipt</Text>
                        <Button url={order.shipping_ref} target="_blank">Download</Button>
                      </InlineStack>
                    ) : (
                      <InlineStack align="space-between">
                        <Text as="p" variant="bodyMd" tone="subdued">Shipping Receipt</Text>
                        <Text as="p" variant="bodyMd" tone="subdued">Not generated</Text>
                      </InlineStack>
                    )}
                  </BlockStack>
                </BlockStack>
              </Box>
            </Card>
          </Layout.Section>

          <Layout.Section variant="oneHalf">
            <Card>
              <Box padding="400">
                <BlockStack gap="400">
                  <Text as="h2" variant="headingMd">GST Summary</Text>
                  
                  <BlockStack gap="200">
                    <InlineStack align="space-between">
                      <Text as="p" variant="bodyMd" tone="subdued">Taxable Amount</Text>
                      <Text as="p" variant="headingMd">
                        {order.currency} {order.total_price?.toFixed(2)}
                      </Text>
                    </InlineStack>
                    
                    {order.cgst_amount > 0 && (
                      <>
                        <InlineStack align="space-between">
                          <Text as="p" variant="bodyMd" tone="subdued">CGST</Text>
                          <Text as="p" variant="bodyMd">
                            {order.currency} {order.cgst_amount?.toFixed(2)}
                          </Text>
                        </InlineStack>
                        
                        <InlineStack align="space-between">
                          <Text as="p" variant="bodyMd" tone="subdued">SGST</Text>
                          <Text as="p" variant="bodyMd">
                            {order.currency} {order.sgst_amount?.toFixed(2)}
                          </Text>
                        </InlineStack>
                      </>
                    )}
                    
                    {order.igst_amount > 0 && (
                      <InlineStack align="space-between">
                        <Text as="p" variant="bodyMd" tone="subdued">IGST</Text>
                        <Text as="p" variant="bodyMd">
                          {order.currency} {order.igst_amount?.toFixed(2)}
                        </Text>
                      </InlineStack>
                    )}
                    
                    <InlineStack align="space-between">
                      <Text as="p" variant="bodyMd" tone="subdued">Total Amount</Text>
                      <Text as="p" variant="headingLg">
                        {order.currency} {order.total_invoice_value?.toFixed(2)}
                      </Text>
                    </InlineStack>
                  </BlockStack>
                </BlockStack>
              </Box>
            </Card>
            
            <Card>
              <Box padding="400">
                <BlockStack gap="400">
                  <Text as="h2" variant="headingMd">Addresses</Text>
                  
                  <InlineStack gap="400" align="start">
                    <Box minWidth="200px">
                      <BlockStack gap="200">
                        <Text as="p" variant="bodyMd" fontWeight="semibold">Billing Address</Text>
                        {order.billing_address ? (
                          <BlockStack gap="100">
                            <Text as="p" variant="bodyMd">
                              {order.billing_address.first_name} {order.billing_address.last_name}
                            </Text>
                            <Text as="p" variant="bodyMd">{order.billing_address.address1}</Text>
                            {order.billing_address.address2 && (
                              <Text as="p" variant="bodyMd">{order.billing_address.address2}</Text>
                            )}
                            <Text as="p" variant="bodyMd">
                              {order.billing_address.city}, {order.billing_address.province} {order.billing_address.zip}
                            </Text>
                            <Text as="p" variant="bodyMd">{order.billing_address.country}</Text>
                          </BlockStack>
                        ) : (
                          <Text as="p" variant="bodyMd" tone="subdued">No billing address</Text>
                        )}
                      </BlockStack>
                    </Box>
                    
                    <Box minWidth="200px">
                      <BlockStack gap="200">
                        <Text as="p" variant="bodyMd" fontWeight="semibold">Shipping Address</Text>
                        {order.shipping_address ? (
                          <BlockStack gap="100">
                            <Text as="p" variant="bodyMd">
                              {order.shipping_address.first_name} {order.shipping_address.last_name}
                            </Text>
                            <Text as="p" variant="bodyMd">{order.shipping_address.address1}</Text>
                            {order.shipping_address.address2 && (
                              <Text as="p" variant="bodyMd">{order.shipping_address.address2}</Text>
                            )}
                            <Text as="p" variant="bodyMd">
                              {order.shipping_address.city}, {order.shipping_address.province} {order.shipping_address.zip}
                            </Text>
                            <Text as="p" variant="bodyMd">{order.shipping_address.country}</Text>
                          </BlockStack>
                        ) : (
                          <Text as="p" variant="bodyMd" tone="subdued">No shipping address</Text>
                        )}
                      </BlockStack>
                    </Box>
                  </InlineStack>
                </BlockStack>
              </Box>
            </Card>
          </Layout.Section>

          <Layout.Section>
            <Card>
              <Box padding="400">
                <BlockStack gap="400">
                  <Text as="h2" variant="headingMd">Order Items</Text>
                  
                  {order.order_items?.length ? (
                    <DataTable
                      columnContentTypes={['text', 'text', 'numeric', 'numeric', 'numeric', 'numeric']}
                      headings={['Item', 'SKU', 'Quantity', 'Price', 'GST Rate', 'Total']}
                      rows={order.order_items.map((item: OrderItem) => [
                        item.title || item.name,
                        item.sku || 'N/A',
                        item.quantity,
                        `${order.currency} ${item.price?.toFixed(2)}`,
                        `${item.gst_rate || 0}%`,
                        `${order.currency} ${item.total_amount?.toFixed(2) || (item.price * item.quantity).toFixed(2)}`
                      ])}
                    />
                  ) : (
                    <Banner tone="info">
                      <p>No items found for this order.</p>
                    </Banner>
                  )}
                </BlockStack>
              </Box>
            </Card>
          </Layout.Section>
        </Layout>

        <Modal
          open={emailModalOpen}
          onClose={() => setEmailModalOpen(false)}
          title="Email Invoice"
          primaryAction={{
            content: 'Send Email',
            onAction: () => emailInvoiceMutation.mutate(),
            loading: emailInvoiceMutation.isPending
          }}
          secondaryActions={[
            {
              content: 'Cancel',
              onAction: () => setEmailModalOpen(false)
            }
          ]}
        >
          <Modal.Section>
            <TextField
              label="Email Address"
              value={emailAddress}
              onChange={setEmailAddress}
              placeholder="customer@example.com"
              type="email"
              autoComplete="off"
            />
          </Modal.Section>
        </Modal>
      </Page>
      
      {toast}
    </Frame>
  );
}

export default OrderDetail;