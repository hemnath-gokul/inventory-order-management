import { useMutation } from '@tanstack/react-query';
import { Button } from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import { useSearchParams } from 'react-router-dom';
import { reportsApi } from '../api/reportsApi';
import { PageHeader } from '../components/PageHeader';
import { PageTabs } from '../components/PageTabs';
import { ProductSalesReport } from '../components/ProductSalesReport';
import { SalesReport } from '../components/SalesReport';
import { LowStockReport, StockValueReport } from '../components/StockReports';
import { usePermissions } from '../hooks/usePermissions';
import { useReportPeriod } from '../hooks/useReportPeriod';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';

type ReportName = 'sales' | 'products' | 'low-stock' | 'stock-value';

const PERIOD = ['range', 'from', 'to'];

export function ReportsPage() {
  // Employees see only which products are low, because the other reports hold costs and profit.
  const { canViewAdminData } = usePermissions();
  const [params] = useSearchParams();
  const wanted = params.get('report');
  const report: ReportName = !canViewAdminData
    ? 'low-stock'
    : wanted === 'products' || wanted === 'low-stock' || wanted === 'stock-value' ? wanted : 'sales';

  if (!canViewAdminData) {
    return (
      <>
        <PageHeader title="Reports" subtitle="Products at or below their reorder level." />
        <LowStockReport />
      </>
    );
  }

  // The period stays when the report changes.
  const address = (name: ReportName) => {
    const next = new URLSearchParams([['report', name]]);
    for (const key of PERIOD) if (params.get(key)) next.set(key, params.get(key)!);
    return `/reports?${next}`;
  };
  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Sales reports count completed orders only."
        actions={report === 'sales' ? <SalesExport /> : report === 'stock-value' ? <ExportButton download={reportsApi.downloadValuationCsv} file="inventory-valuation.csv" /> : null}
        dense
      />
      <PageTabs
        label="Reports"
        current={address(report)}
        tabs={[
          { label: 'Sales', to: address('sales') },
          { label: 'Products and categories', to: address('products') },
          { label: 'Low stock', to: address('low-stock') },
          { label: 'Stock value', to: address('stock-value') },
        ]}
      />
      {report === 'sales' ? <SalesReport /> : report === 'products' ? <ProductSalesReport /> : report === 'low-stock' ? <LowStockReport /> : <StockValueReport />}
    </>
  );
}

function SalesExport() {
  const { from, to, groupBy, problem } = useReportPeriod();
  return <ExportButton download={() => reportsApi.downloadSalesCsv({ from, to, groupBy })} file="sales-report.csv" disabled={Boolean(problem)} />;
}

function ExportButton({ download, file, disabled = false }: { download: () => Promise<void>; file: string; disabled?: boolean }) {
  const { showError, showSuccess } = useToast();
  const save = useMutation({
    mutationFn: download,
    onSuccess: () => showSuccess(`Downloaded ${file}`),
    onError: (error) => showError(extractErrorMessage(error)),
  });
  return (
    <Button variant="outlined" startIcon={<DownloadOutlinedIcon />} disabled={disabled || save.isPending} onClick={() => save.mutate()}>
      Export CSV
    </Button>
  );
}
