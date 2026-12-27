import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Box } from '@mui/material';
import { reportsApi } from '../api/reportsApi';
import type { InventoryValuationResponse, LowStockReportResponse } from '../api/types';
import { tableProps, useListParams } from '../hooks/useListParams';
import { formatCurrency, formatInteger } from '../utils/formatters';
import { DataTable, type DataTableColumn } from './DataTable';
import { KeyFigures } from './KeyFigures';
import { NameCell } from './NameCell';
import { Count, Soft } from './Soft';
import { StatusLabel } from './StatusLabel';
import { StockLevel } from './StockLevel';

const lowColumns: DataTableColumn<LowStockReportResponse>[] = [
  { id: 'name', label: 'Product', sortField: 'name', phone: 'name', render: (p) => <NameCell name={p.name} note={`${p.sku}, ${p.categoryName}`} to={`/products?product=${p.productId}`} /> },
  { id: 'supplier', label: 'Supplier', phone: 'hidden', wideOnly: true, render: (p) => (p.supplierName ? p.supplierName : <Soft>None</Soft>) },
  { id: 'level', label: 'Level', minWidth: 140, phone: 'note', render: (p) => <StockLevel quantity={p.quantity} reorderLevel={p.reorderLevel} /> },
  { id: 'quantity', label: 'Left', sortField: 'quantity', numeric: true, phone: 'number', render: (p) => <Count value={p.quantity} word="left" /> },
  { id: 'reorderLevel', label: 'Reorder at', sortField: 'reorderLevel', numeric: true, phone: 'hidden', render: (p) => formatInteger(p.reorderLevel) },
  { id: 'status', label: 'Status', phone: 'state', render: (p) => <StatusLabel status={p.status} /> },
];

/** Everybody may see it, so it holds no amounts. */
export function LowStockReport() {
  const list = useListParams([], { sortField: 'quantity', sortDirection: 'asc' });
  const query = useQuery({
    queryKey: ['reports', 'low-stock', list.page, list.size, list.sort],
    queryFn: () => reportsApi.getLowStock({ page: list.page, size: list.size, sort: list.sort }),
    placeholderData: keepPreviousData,
  });
  return (
    <DataTable
      label="Low stock"
      columns={lowColumns}
      rowKey={(p) => p.productId}
      {...tableProps(list, query)}
      emptyTitle="Everything is in stock"
      emptyDescription="No product is at or below its reorder level."
    />
  );
}

const valueColumns: DataTableColumn<InventoryValuationResponse>[] = [
  { id: 'name', label: 'Product', sortField: 'name', phone: 'name', render: (p) => <NameCell name={p.name} note={p.sku} to={`/products?product=${p.productId}`} /> },
  { id: 'category', label: 'Category', phone: 'hidden', wideOnly: true, render: (p) => <Soft>{p.categoryName}</Soft> },
  { id: 'quantity', label: 'In stock', sortField: 'quantity', numeric: true, phone: 'note', render: (p) => <Count value={p.quantity} word="in stock" /> },
  { id: 'costPrice', label: 'Cost', sortField: 'costPrice', numeric: true, phone: 'hidden', render: (p) => (p.costPrice === null ? <Soft>Not known</Soft> : formatCurrency(p.costPrice)) },
  { id: 'unitPrice', label: 'Price', sortField: 'unitPrice', numeric: true, phone: 'hidden', wideOnly: true, render: (p) => formatCurrency(p.unitPrice) },
  { id: 'totalCostValue', label: 'Value at cost', numeric: true, phone: 'number', render: (p) => <strong>{formatCurrency(p.totalCostValue)}</strong> },
  { id: 'totalRetailValue', label: 'Value at price', numeric: true, phone: 'state', render: (p) => <Soft>{formatCurrency(p.totalRetailValue)}<Box component="span" sx={{ display: { md: 'none' } }}> at price</Box></Soft> },
];

export function StockValueReport() {
  const list = useListParams([], { sortField: 'name', sortDirection: 'asc' });
  const query = useQuery({
    queryKey: ['reports', 'valuation', list.page, list.size, list.sort],
    queryFn: () => reportsApi.getInventoryValuation({ page: list.page, size: list.size, sort: list.sort }),
    placeholderData: keepPreviousData,
  });
  const summary = useQuery({ queryKey: ['dashboard', 'summary'], queryFn: reportsApi.getDashboardSummary });
  return (
    <>
      {summary.isError ? null : (
        <Box sx={{ mb: 2 }}>
          <KeyFigures
            entries={[
              ['Value at cost', summary.data && formatCurrency(summary.data.totalInventoryValue)],
              ['Active products', query.data && formatInteger(query.data.totalElements)],
            ]}
          />
        </Box>
      )}
      <DataTable
        label="Stock value"
        columns={valueColumns}
        rowKey={(p) => p.productId}
        {...tableProps(list, query)}
        emptyTitle="No active products"
        emptyDescription="Add a product to see what your stock is worth."
      />
    </>
  );
}
