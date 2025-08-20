import { useState } from 'react';
import {
  Page,
  Layout,
  Card,
  DataTable,
  Badge,
  Button,
  Text,
  TextField,
  Select,
  Banner,
  Spinner,
  Box,
  InlineStack,
  BlockStack,
  Filters
} from '@shopify/polaris';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import Link from 'next/link';
import { ordersApi, invoicesApi } from '../../utils/api';
import type { Order } from '../../types';

function Orders() {
  const [statusFilter, setStatusFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const limit = 50;

  const buildQueryParams = () => {
    const params: any = { limit };
    if (statusFilter) params.status = statusFilter;
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    return params;
  };

  const { data: ordersData, isLoading, error } = useQuery({
    queryKey: ['orders', statusFilter, startDate, endDate, currentPage],
    queryFn: () => ordersApi.getOrders(buildQueryParams()),
    keepPreviousData: true
  });

  const handleClearFilters = () => {
    setStatusFilter('');
    setStartDate('');
    setEndDate('');
    setCurrentPage(1);
  };

  const statusOptions = [
    { label: 'All Status', value: '' },
    { label: 'Pending', value: 'pending' },
    { label: 'Fulfilled', value: 'fulfilled' },
    { label: 'Cancelled', value: 'cancelled' }
  ];

  const getOrderStatusBadge = (status: string) => {
    const statusMap: Record<string, 'success' | 'warning' | 'critical' | 'info'> = {
      fulfilled: 'success',
      pending: 'warning',
      cancelled: 'critical'
    };
    return <Badge tone={statusMap[status] || 'info'}>{status}</Badge>;
  };

  const generateInvoice = async (orderId: string) => {
    try {
      await invoicesApi.generateInvoice({ order_id: orderId });
      window.location.reload();
    } catch (error) {
      console.error('Failed to generate invoice:', error);
    }
  };

  const appliedFilters = [];
  if (statusFilter) {
    appliedFilters.push({
      key: 'status',
      label: `Status: ${statusOptions.find(opt => opt.value === statusFilter)?.label}`,
      onRemove: () => setStatusFilter('')
    });
  }
  if (startDate || endDate) {
    appliedFilters.push({
      key: 'dateRange',
      label: `Date: ${startDate || 'Any'} to ${endDate || 'Any'}`,
      onRemove: () => {
        setStartDate('');
        setEndDate('');
      }
    });
  }

  if (error) {
    return (
      <Page title="Orders">
        <Layout>
          <Layout.Section>
            <Banner tone="critical">
              <p>Failed to load orders. Please try again.</p>
            </Banner>
          </Layout.Section>
        </Layout>
      </Page>
    );
  }

  return (
    <Page
      title="Orders"
      subtitle={`${ordersData?.count || 0} orders`}
      primaryAction={{
        content: 'Refresh',
        onAction: () => window.location.reload()
      }}
    >
      <Layout>
        <Layout.Section>
          <Card>
            <Box padding="400">
              <BlockStack gap="400">
                <Text as="h2" variant="headingMd">Filters</Text>
                
                <InlineStack gap="400">
                  <Box minWidth="200px">
                    <Select
                      label="Status"
                      value={statusFilter}
                      onChange={setStatusFilter}
                      options={statusOptions}
                    />
                  </Box>
                  <Box minWidth="150px">
                    <TextField
                      label="Start Date"
                      value={startDate}
                      onChange={setStartDate}
                      type="date"
                      autoComplete="off"
                    />
                  </Box>
                  <Box minWidth="150px">
                    <TextField
                      label="End Date"
                      value={endDate}
                      onChange={setEndDate}
                      type="date"
                      autoComplete="off"
                    />
                  </Box>
                  <Button onClick={handleClearFilters}>
                    Clear Filters
                  </Button>
                </InlineStack>

                {appliedFilters.length > 0 && (
                  <InlineStack gap="200">
                    {appliedFilters.map((filter) => (
                      <InlineStack key={filter.key} gap="100">
                        <Badge tone="info">{filter.label}</Badge>
                        <Button
                          variant="plain"
                          onClick={filter.onRemove}
                          size="micro"
                        >
                          Remove
                        </Button>
                      </InlineStack>
                    ))}
                  </InlineStack>
                )}
              </BlockStack>
            </Box>
            
            {isLoading ? (
              <Box padding="800">
                <InlineStack align="center" gap="400">
                  <Spinner size="large" />
                  <Text as="p" variant="bodyMd" tone="subdued">
                    Loading orders...
                  </Text>
                </InlineStack>
              </Box>
            ) : ordersData?.orders?.length ? (
              <>
                <DataTable
                  columnContentTypes={['text', 'text', 'text', 'text', 'text', 'text']}
                  headings={['Order ID', 'Customer', 'Status', 'Total', 'Date', 'Actions']}
                  rows={ordersData.orders.map((order: Order) => [
                    <Link href={`/orders/${order.order_id}`} key={order.order_id}>
                      <Button variant="plain">{order.order_id}</Button>
                    </Link>,
                    order.customer_name || 'Guest',
                    getOrderStatusBadge(order.fulfillment_status),
                    `${order.currency} ${order.total_invoice_value?.toFixed(2) || order.total_price?.toFixed(2)}`,
                    format(new Date(order.order_date || order.created_at), 'MMM dd, yyyy'),
                    <InlineStack gap="200" key={`actions-${order.order_id}`}>
                      {order.invoice_ref && (
                        <Button size="micro" url={order.invoice_ref} target="_blank">
                          Invoice
                        </Button>
                      )}
                      {order.shipping_ref && (
                        <Button size="micro" url={order.shipping_ref} target="_blank">
                          Receipt
                        </Button>
                      )}
                      {!order.invoice_ref && order.fulfillment_status === 'fulfilled' && (
                        <Button
                          size="micro"
                          onClick={() => generateInvoice(order.order_id)}
                        >
                          Generate Invoice
                        </Button>
                      )}
                    </InlineStack>
                  ])}
                />
                
                {ordersData.next_key && (
                  <Box padding="400">
                    <InlineStack align="center">
                      <Button
                        onClick={() => setCurrentPage(currentPage + 1)}
                        loading={isLoading}
                      >
                        Load More
                      </Button>
                    </InlineStack>
                  </Box>
                )}
              </>
            ) : (
              <Box padding="800">
                <Banner tone="info">
                  <p>No orders found matching your criteria.</p>
                </Banner>
              </Box>
            )}
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}

export default Orders;