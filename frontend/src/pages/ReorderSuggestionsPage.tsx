import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Button, Chip, Paper, Typography } from '@mui/material';
import ListAltOutlinedIcon from '@mui/icons-material/ListAltOutlined';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { productsApi } from '../api/productsApi';
import { reportsApi } from '../api/reportsApi';
import { suppliersApi } from '../api/suppliersApi';
import type { ReorderSuggestionResponse, SupplierResponse } from '../api/types';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { GuardedButton } from '../components/GuardedButton';
import { LoadingState } from '../components/LoadingState';
import { PageHeader } from '../components/PageHeader';
import { SearchSelect } from '../components/SearchSelect';
import { SuggestionTable } from '../components/SuggestionTable';
import { usePermissions } from '../hooks/usePermissions';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency, formatInteger } from '../utils/formatters';
import { activeSuppliers } from '../utils/selectSources';
import type { NewPurchaseOrderPrefill } from './NewPurchaseOrderPage';

/** The most entries that the server gives at once. */
const MOST = 100;

/** The heading and the names below say what the field is for, so its label is only for screen readers. */
const HIDDEN = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' } as const;

/** What to order, supplier by supplier. It opens with the supplier who has the most shortages. */
export function ReorderSuggestionsPage() {
  const { isAdmin, canViewAdminData } = usePermissions();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const productId = Number(params.get('product')) || null;
  const chosenId = params.get('supplierId');
  const chosenName = params.get('supplier');
  // Only what was taken out is kept, so new suggestions are chosen by themselves.
  const [left, setLeft] = useState<ReadonlySet<number>>(new Set());

  const shortQuery = useQuery({
    queryKey: ['reports', 'low-stock', 'suppliers'],
    queryFn: () => reportsApi.getLowStock({ page: 0, size: MOST, sort: 'quantity,asc' }),
  });
  const short = useMemo(() => countBySupplier(shortQuery.data?.content ?? []), [shortQuery.data]);
  const isComplete = (shortQuery.data?.totalElements ?? 0) <= MOST;

  // Opened for one product, for example from the dashboard.
  const productQuery = useQuery({
    queryKey: ['products', 'detail', productId],
    queryFn: () => productsApi.get(productId!),
    enabled: productId !== null && !chosenId && !chosenName,
  });
  const wantedId = chosenId ?? (chosenName ? '' : String(productQuery.data?.supplierId ?? ''));
  const wantedName = wantedId || productId ? chosenName ?? '' : chosenName ?? short.suppliers[0]?.[0] ?? '';
  const supplierQuery = useQuery({
    queryKey: ['suppliers', 'wanted', wantedId || wantedName],
    queryFn: () => (wantedId ? suppliersApi.getById(Number(wantedId)) : findByName(wantedName)),
    enabled: Boolean(wantedId || wantedName),
  });
  const supplier = supplierQuery.data;

  const query = useQuery({
    queryKey: ['reorder-suggestions', String(supplier?.id)],
    queryFn: () => suppliersApi.getReorderSuggestions(supplier!.id),
    enabled: Boolean(supplier),
  });
  const suggestions = query.data ?? [];
  const chosen = suggestions.filter((one) => !left.has(one.productId));
  const cost = chosen.reduce((sum, one) => sum + (one.costPrice ?? 0) * one.suggestedOrderQuantity, 0);
  const withoutCost = chosen.filter((one) => one.costPrice === null).length;

  const choose = (next: Record<string, string>) => {
    setLeft(new Set());
    setParams(next, { replace: true });
  };
  const toggle = (id: number) =>
    setLeft((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const createPurchaseOrder = () => {
    const prefill: NewPurchaseOrderPrefill = { supplierId: supplier!.id, items: chosen.map(toLine) };
    navigate('/purchase-orders/new', { state: { prefill } });
  };

  const failed = [shortQuery, productQuery, supplierQuery, query].find((one) => one.isError && (one !== shortQuery || !supplier));
  const isLoading = [shortQuery, productQuery, supplierQuery, query].some((one) => one.isLoading);

  const body = failed ? (
    <ErrorState message={extractErrorMessage(failed.error)} onRetry={() => void failed.refetch()} />
  ) : isLoading && !query.data ? (
    <LoadingState variant="table" rows={4} />
  ) : !supplier ? (
    productQuery.data ? (
      <EmptyState title={`${productQuery.data.name} has no supplier yet`} description="Add one to the product, or choose a supplier here." />
    ) : short.total === 0 ? (
      <EmptyState title="Everything is in stock" description="No product is at or below its reorder level." />
    ) : (
      <EmptyState title="Choose a supplier" description="The products that are short have no supplier yet. Add one to each product, or choose a supplier here." />
    )
  ) : suggestions.length === 0 ? (
    <EmptyState title="Nothing to reorder here" description="No product of this supplier is at or below its reorder level." />
  ) : (
    <>
      <Typography variant="subtitle1" component="h2" sx={{ px: 2, pt: 1.75, pb: 1 }}>
        {suggestions.length === 1 ? '1 product' : `${formatInteger(suggestions.length)} products`} from {supplier.name}
      </Typography>
      <SuggestionTable label={`Reorder suggestions for ${supplier.name}`} suggestions={suggestions} withCost={canViewAdminData} left={left} onToggle={canViewAdminData ? toggle : undefined} />
      {canViewAdminData ? (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25, px: 2, py: 1.75 }}>
          <Box aria-live="polite" sx={{ mr: 'auto', fontVariantNumeric: 'tabular-nums' }}>
            {formatInteger(chosen.length)} chosen, <strong>{formatCurrency(cost)}</strong>
            {withoutCost > 0 ? ` and ${formatInteger(withoutCost)} without a known cost` : ''}
          </Box>
          {isAdmin ? (
            <Button variant="contained" startIcon={<ListAltOutlinedIcon />} disabled={chosen.length === 0} onClick={createPurchaseOrder}>Create purchase order</Button>
          ) : (
            <GuardedButton variant="contained" startIcon={<ListAltOutlinedIcon />}>Create purchase order</GuardedButton>
          )}
        </Box>
      ) : null}
    </>
  );

  return (
    <>
      <PageHeader
        title="Reorder suggestions"
        subtitle="Products at or below their reorder level. The suggested quantity is twice the reorder level, minus what is left."
      />
      <Box sx={{ width: { xs: '100%', md: 280 }, mb: 1.5, '& .MuiInputLabel-root': HIDDEN }}>
        <SearchSelect
          source={activeSuppliers}
          size="small"
          label="Supplier"
          placeholder="Type a supplier"
          value={supplier ? String(supplier.id) : ''}
          valueLabel={supplier?.name}
          onChange={(id) => choose({ supplierId: id })}
        />
      </Box>
      {short.suppliers.length > 0 ? (
        <Box role="group" aria-label="Suppliers with shortages" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75, mb: 1.75, color: 'text.secondary', fontSize: '0.8125rem' }}>
          <span>Short now:</span>
          {short.suppliers.map(([name, count]) => (
            <Chip
              key={name}
              variant="outlined"
              // With more shortages than one answer holds, the numbers would be too small.
              label={isComplete ? `${name}  ${formatInteger(count)}` : name}
              aria-pressed={name === supplier?.name}
              onClick={() => choose({ supplier: name })}
              sx={{ whiteSpace: 'pre', ...(name === supplier?.name && { color: 'accent.ink', bgcolor: 'accent.wash', borderColor: 'accent.ink' }) }}
            />
          ))}
          {short.withoutSupplier > 0 ? <span>and {formatInteger(short.withoutSupplier)} without a supplier</span> : null}
        </Box>
      ) : null}
      <Paper>{body}</Paper>
    </>
  );
}

function countBySupplier(rows: { supplierName: string | null }[]) {
  const counts = new Map<string, number>();
  let withoutSupplier = 0;
  for (const { supplierName } of rows) {
    if (supplierName) counts.set(supplierName, (counts.get(supplierName) ?? 0) + 1);
    else withoutSupplier += 1;
  }
  return { total: rows.length, withoutSupplier, suppliers: [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) };
}

/** The report knows only the name, and every name exists once. */
async function findByName(name: string): Promise<SupplierResponse> {
  const { content } = await suppliersApi.list({ page: 0, size: MOST, search: name });
  const found = content.find((one) => one.name === name);
  if (!found) throw new Error(`There is no supplier with the name ${name}.`);
  return found;
}

function toLine(one: ReorderSuggestionResponse): NewPurchaseOrderPrefill['items'][number] {
  return { productId: one.productId, sku: one.sku, name: one.name, quantityOrdered: one.suggestedOrderQuantity, unitCost: one.costPrice };
}
