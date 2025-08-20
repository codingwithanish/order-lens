import { useState } from 'react';
import {
  Page,
  Layout,
  Card,
  DataTable,
  Badge,
  Button,
  Text,
  Spinner,
  Banner,
  ButtonGroup,
  Box,
  InlineStack,
  BlockStack
} from '@shopify/polaris';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ordersApi, gstReportsApi, invoicesApi } from '../utils/api';
import type { Order, GSTSummary, InvoicesResponse } from '../types';

type PeriodType = 'monthly' | 'quarterly' | 'yearly';

function Dashboard() {
  const [selectedPeriod, setSelectedPeriod] = useState<PeriodType>('monthly');

  const { data: ordersData, isLoading: ordersLoading } = useQuery({
    queryKey: ['recent-orders'],
    queryFn: () => ordersApi.getOrders({ limit: 10 }),
    refetchInterval: 30000
  });

  const { data: gstSummary, isLoading: gstLoading } = useQuery({
    queryKey: ['gst-summary', selectedPeriod],
    queryFn: () => gstReportsApi.getGSTSummary(selectedPeriod),
    refetchInterval: 60000
  });

  const { data: invoicesData, isLoading: invoicesLoading } = useQuery({
    queryKey: ['recent-invoices'],
    queryFn: () => invoicesApi.getInvoices({ limit: 5 }),
    refetchInterval: 30000
  });

  if (ordersLoading || gstLoading || invoicesLoading) {
    return (
      <Page title="Dashboard">
        <Layout>
          <Layout.Section>
            <Card>
              <Box padding="800">
                <InlineStack align="center" gap="400">
                  <Spinner size="large" />
                  <Text as="p" variant="bodyMd" tone="subdued">
                    Loading dashboard...
                  </Text>
                </InlineStack>
              </Box>
            </Card>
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

  const periodButtons = [
    { key: 'monthly', label: 'Monthly' },
    { key: 'quarterly', label: 'Quarterly' },
    { key: 'yearly', label: 'Yearly' }
  ];

  return (
    <Page
      title="Dashboard"
      subtitle="Overview of your orders, invoices, and GST reports"
      primaryAction={{
        content: 'Generate GST Report',
        url: '/gst-reports'
      }}
    >
      <Layout>
        <Layout.Section variant="oneHalf">
          <Card>
            <Box padding="400">
              <BlockStack gap="400">
                <Text as="h2" variant="headingMd">
                  GST Summary
                </Text>
                
                <InlineStack gap="200">
                  <Text as="p" variant="bodyMd" tone="subdued">
                    Period:
                  </Text>
                  <ButtonGroup>
                    {periodButtons.map((period) => (
                      <Button
                        key={period.key}
                        pressed={selectedPeriod === period.key}
                        onClick={() => setSelectedPeriod(period.key as PeriodType)}
                      >
                        {period.label}
                      </Button>
                    ))}
                  </ButtonGroup>
                </InlineStack>

                {gstSummary ? (
                  <BlockStack gap="300">
                    <InlineStack align="space-between">
                      <BlockStack gap="100">
                        <Text as="p" variant="bodyMd" tone="subdued">
                          Total Invoices
                        </Text>
                        <Text as="p" variant="headingLg">
                          {gstSummary.summary?.total_invoices || 0}
                        </Text>
                      </BlockStack>
                      <BlockStack gap="100">
                        <Text as="p" variant="bodyMd" tone="subdued">
                          Taxable Amount
                        </Text>
                        <Text as="p" variant="headingLg">
                          ₹{gstSummary.summary?.total_taxable_amount?.toFixed(2) || '0.00'}
                        </Text>
                      </BlockStack>
                    </InlineStack>

                    <InlineStack align="space-between">
                      <BlockStack gap="100">
                        <Text as="p" variant="bodyMd" tone="subdued">
                          CGST
                        </Text>
                        <Text as="p" variant="bodyMd">
                          ₹{gstSummary.summary?.total_cgst?.toFixed(2) || '0.00'}
                        </Text>
                      </BlockStack>
                      <BlockStack gap="100">
                        <Text as="p" variant="bodyMd" tone="subdued">
                          SGST
                        </Text>
                        <Text as="p" variant="bodyMd">
                          ₹{gstSummary.summary?.total_sgst?.toFixed(2) || '0.00'}
                        </Text>
                      </BlockStack>
                      <BlockStack gap="100">
                        <Text as="p" variant="bodyMd" tone="subdued">
                          IGST
                        </Text>
                        <Text as="p" variant="bodyMd">
                          ₹{gstSummary.summary?.total_igst?.toFixed(2) || '0.00'}
                        </Text>
                      </BlockStack>
                    </InlineStack>

                    <BlockStack gap="100">
                      <Text as="p" variant="bodyMd" tone="subdued">
                        Grand Total
                      </Text>
                      <Text as="p" variant="headingXl">
                        ₹{gstSummary.summary?.grand_total?.toFixed(2) || '0.00'}
                      </Text>
                    </BlockStack>
                  </BlockStack>
                ) : (
                  <Banner tone="info">
                    <p>No GST data available for the selected period.</p>
                  </Banner>
                )}
              </BlockStack>
            </Box>
          </Card>
        </Layout.Section>

        <Layout.Section variant="oneHalf">
          <Card>
            <Box padding="400">
              <BlockStack gap="400">
                <Text as="h2" variant="headingMd">
                  Recent Invoices
                </Text>
                
                {invoicesData?.invoices?.length ? (
                  <BlockStack gap="200">
                    {invoicesData.invoices.slice(0, 5).map((invoice) => (
                      <Box key={invoice.SK} padding="200" background="bg-surface-secondary">
                        <InlineStack align="space-between">
                          <BlockStack gap="100">
                            <Text as="p" variant="bodyMd" fontWeight="semibold">
                              Invoice #{invoice.SK.replace('invoice#', '')}
                            </Text>
                            <Text as="p" variant="bodyMd" tone="subdued">
                              Order: {invoice.order_id}
                            </Text>
                            <Text as="p" variant="bodyMd" tone="subdued">
                              {format(new Date(invoice.generated_at), 'MMM dd, yyyy')}
                            </Text>
                          </BlockStack>
                          <Button 
                            url={`/invoices/${invoice.SK.replace('invoice#', '')}`}
                            size="micro"
                          >
                            View
                          </Button>
                        </InlineStack>
                      </Box>
                    ))}
                  </BlockStack>
                ) : (
                  <Banner tone="info">
                    <p>No invoices found. Invoices will appear here after orders are fulfilled.</p>
                  </Banner>
                )}
              </BlockStack>
            </Box>
          </Card>
        </Layout.Section>

        <Layout.Section>
          <Card>
            <Box padding="400">
              <BlockStack gap="400">
                <Text as="h2" variant="headingMd">
                  Recent Orders
                </Text>
                
                {ordersData?.orders?.length ? (
                  <>
                    <DataTable
                      columnContentTypes={['text', 'text', 'text', 'text', 'text']}
                      headings={['Order ID', 'Customer', 'Status', 'Total', 'Date']}
                      rows={ordersData.orders.slice(0, 10).map((order: Order) => [
                        order.order_id,
                        order.customer_name || 'Guest',
                        getOrderStatusBadge(order.fulfillment_status),
                        `${order.currency} ${order.total_invoice_value?.toFixed(2) || order.total_price?.toFixed(2)}`,
                        format(new Date(order.order_date || order.created_at), 'MMM dd, yyyy')
                      ])}
                    />
                    
                    <InlineStack align="end">
                      <Button url="/orders">View all orders</Button>
                    </InlineStack>
                  </>
                ) : (
                  <Banner tone="info">
                    <p>No orders found. Orders will appear here once you start receiving them through Shopify.</p>
                  </Banner>
                )}
              </BlockStack>
            </Box>
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}

export default Dashboard;