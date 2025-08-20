import { useState } from 'react';
import {
  Page,
  Layout,
  Card,
  Button,
  TextField,
  Select,
  DataTable,
  Banner,
  Spinner,
  Modal,
  Toast,
  Frame,
  Text,
  Box,
  InlineStack,
  BlockStack,
  ButtonGroup
} from '@shopify/polaris';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, subMonths, startOfMonth, endOfMonth } from 'date-fns';
import { gstReportsApi } from '../../utils/api';
import type { GSTReport } from '../../types';

function GSTReports() {
  const queryClient = useQueryClient();
  const [generateModalOpen, setGenerateModalOpen] = useState(false);
  const [startDate, setStartDate] = useState(format(startOfMonth(subMonths(new Date(), 1)), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState(format(endOfMonth(subMonths(new Date(), 1)), 'yyyy-MM-dd'));
  const [reportFormat, setReportFormat] = useState('both');
  const [toastActive, setToastActive] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const { data: reportsData, isLoading } = useQuery({
    queryKey: ['gst-reports'],
    queryFn: () => gstReportsApi.getGSTReports()
  });

  const generateReportMutation = useMutation({
    mutationFn: () => gstReportsApi.generateGSTReport({
      start_date: startDate,
      end_date: endDate,
      format: reportFormat
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gst-reports'] });
      setGenerateModalOpen(false);
      showToast('GST report generated successfully');
    },
    onError: () => {
      showToast('Failed to generate GST report');
    }
  });

  const showToast = (message: string) => {
    setToastMessage(message);
    setToastActive(true);
  };

  const formatOptions = [
    { label: 'PDF Only', value: 'pdf' },
    { label: 'Excel Only', value: 'excel' },
    { label: 'Both PDF and Excel', value: 'both' }
  ];

  const quickDateRanges = [
    {
      label: 'Last Month',
      action: () => {
        const lastMonth = subMonths(new Date(), 1);
        setStartDate(format(startOfMonth(lastMonth), 'yyyy-MM-dd'));
        setEndDate(format(endOfMonth(lastMonth), 'yyyy-MM-dd'));
      }
    },
    {
      label: 'This Quarter',
      action: () => {
        const now = new Date();
        const quarter = Math.floor(now.getMonth() / 3);
        const quarterStart = new Date(now.getFullYear(), quarter * 3, 1);
        const quarterEnd = new Date(now.getFullYear(), quarter * 3 + 3, 0);
        setStartDate(format(quarterStart, 'yyyy-MM-dd'));
        setEndDate(format(quarterEnd, 'yyyy-MM-dd'));
      }
    },
    {
      label: 'This Year',
      action: () => {
        const now = new Date();
        setStartDate(format(new Date(now.getFullYear(), 0, 1), 'yyyy-MM-dd'));
        setEndDate(format(new Date(now.getFullYear(), 11, 31), 'yyyy-MM-dd'));
      }
    }
  ];

  const toast = toastActive ? (
    <Toast
      content={toastMessage}
      onDismiss={() => setToastActive(false)}
    />
  ) : null;

  return (
    <Frame>
      <Page
        title="GST Reports"
        subtitle={`${reportsData?.count || 0} reports generated`}
        primaryAction={{
          content: 'Generate New Report',
          onAction: () => setGenerateModalOpen(true)
        }}
      >
        <Layout>
          <Layout.Section>
            <Card>
              <Box padding="400">
                {isLoading ? (
                  <InlineStack align="center" gap="400">
                    <Spinner size="large" />
                    <Text as="p" variant="bodyMd" tone="subdued">
                      Loading GST reports...
                    </Text>
                  </InlineStack>
                ) : reportsData?.gst_reports?.length ? (
                  <DataTable
                    columnContentTypes={['text', 'text', 'numeric', 'numeric', 'numeric', 'text']}
                    headings={['Report ID', 'Period', 'Total Invoices', 'Taxable Amount', 'Total Tax', 'Downloads']}
                    rows={reportsData.gst_reports.map((report: GSTReport) => [
                      report.SK.replace('report#', ''),
                      `${format(new Date(report.start_date), 'MMM dd, yyyy')} - ${format(new Date(report.end_date), 'MMM dd, yyyy')}`,
                      report.total_invoices,
                      `₹${report.total_taxable?.toFixed(2)}`,
                      `₹${(report.cgst_total + report.sgst_total + report.igst_total)?.toFixed(2)}`,
                      <InlineStack gap="200" key={report.SK}>
                        {report.pdf_url && (
                          <Button size="micro" url={report.pdf_url} target="_blank">
                            PDF
                          </Button>
                        )}
                        {report.excel_url && (
                          <Button size="micro" url={report.excel_url} target="_blank">
                            Excel
                          </Button>
                        )}
                      </InlineStack>
                    ])}
                  />
                ) : (
                  <Banner tone="info">
                    <p>No GST reports generated yet. Click "Generate New Report" to create your first report.</p>
                  </Banner>
                )}
              </Box>
            </Card>
          </Layout.Section>
        </Layout>

        <Modal
          open={generateModalOpen}
          onClose={() => setGenerateModalOpen(false)}
          title="Generate GST Report"
          primaryAction={{
            content: 'Generate Report',
            onAction: () => generateReportMutation.mutate(),
            loading: generateReportMutation.isPending,
            disabled: !startDate || !endDate || new Date(startDate) >= new Date(endDate)
          }}
          secondaryActions={[
            {
              content: 'Cancel',
              onAction: () => setGenerateModalOpen(false)
            }
          ]}
        >
          <Modal.Section>
            <BlockStack gap="400">
              <InlineStack gap="400">
                <Box minWidth="200px">
                  <TextField
                    label="Start Date"
                    value={startDate}
                    onChange={setStartDate}
                    type="date"
                    autoComplete="off"
                  />
                </Box>
                <Box minWidth="200px">
                  <TextField
                    label="End Date"
                    value={endDate}
                    onChange={setEndDate}
                    type="date"
                    autoComplete="off"
                  />
                </Box>
              </InlineStack>
              
              <BlockStack gap="200">
                <Text as="p" variant="bodyMd" tone="subdued">Quick ranges:</Text>
                <ButtonGroup>
                  {quickDateRanges.map(range => (
                    <Button
                      key={range.label}
                      onClick={range.action}
                    >
                      {range.label}
                    </Button>
                  ))}
                </ButtonGroup>
              </BlockStack>
              
              <Select
                label="Report Format"
                value={reportFormat}
                onChange={setReportFormat}
                options={formatOptions}
              />
              
              {startDate && endDate && new Date(startDate) < new Date(endDate) && (
                <Banner tone="info">
                  <p>
                    This report will include all fulfilled orders from{' '}
                    <strong>{format(new Date(startDate), 'MMM dd, yyyy')}</strong> to{' '}
                    <strong>{format(new Date(endDate), 'MMM dd, yyyy')}</strong>.
                  </p>
                </Banner>
              )}
              
              {startDate && endDate && new Date(startDate) >= new Date(endDate) && (
                <Banner tone="critical">
                  <p>End date must be after start date.</p>
                </Banner>
              )}
            </BlockStack>
          </Modal.Section>
        </Modal>
      </Page>
      
      {toast}
    </Frame>
  );
}

export default GSTReports;