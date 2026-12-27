import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Box, Button, MenuItem, Paper, TablePagination, TextField, Typography } from '@mui/material';
import { inventoryApi } from '../api/inventoryApi';
import { productsApi } from '../api/productsApi';
import type { MovementType } from '../api/types';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { DateRange, FilterBar } from '../components/FilterBar';
import { LoadingState } from '../components/LoadingState';
import { MovementTable } from '../components/MovementTable';
import { SearchSelect } from '../components/SearchSelect';
import { StockHeader } from '../components/StockHeader';
import { StockLevel } from '../components/StockLevel';
import { useListParams } from '../hooks/useListParams';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatInteger, toEndOfDayIso, toStartOfDayIso } from '../utils/formatters';
import { activeProducts } from '../utils/selectSources';

const FILTERS = ['product', 'type', 'from', 'to'] as const;
const KINDS = ['IN', 'OUT', 'ADJUSTMENT'];
const products = activeProducts();

export function MovementsPage() {
  const list = useListParams(FILTERS, { sortField: 'createdAt', sortDirection: 'desc' });
  const { from, to } = list.filters;
  const productId = Number(list.filters.product) || null;
  const type = KINDS.includes(list.filters.type) ? list.filters.type : '';
  const active = [type, from, to].filter(Boolean).length;

  const productQuery = useQuery({
    queryKey: ['products', 'detail', productId],
    queryFn: () => productsApi.get(productId!),
    enabled: productId !== null,
  });
  const query = useQuery({
    queryKey: ['inventory-movements', productId, list.page, list.size, type, from, to],
    queryFn: () =>
      inventoryApi.listMovements(productId!, {
        page: list.page,
        size: list.size,
        sort: 'createdAt,desc',
        type: (type as MovementType) || undefined,
        from: toStartOfDayIso(from),
        to: toEndOfDayIso(to),
      }),
    enabled: productId !== null,
    // Another page of the same product only: numbers of another product must not stand under this name.
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === productId ? keepPreviousData(previous) : undefined),
  });
  const clear = () => list.setFilters({ type: '', from: '', to: '' });
  const product = productQuery.data;
  const failed = productQuery.error ?? query.error;

  return (
    <>
      <StockHeader tab="Movements" subtitle="Every delivery, sale and correction of one product." />
      <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1, alignItems: 'flex-start' }}>
        <SearchSelect
          source={products}
          size="small"
          label="Product"
          placeholder="Type a product"
          value={productId ? String(productId) : ''}
          valueLabel={product?.name}
          onChange={(id) => list.setFilter('product', id)}
          sx={{ width: { xs: '100%', md: 300 }, mb: 1.5, '& .MuiInputLabel-root': { position: 'absolute', clipPath: 'inset(50%)' } }}
        />
        {productId ? (
          <FilterBar active={active} onClear={clear}>
            <TextField select size="small" label="Kind of movement" value={type} onChange={(event) => list.setFilter('type', event.target.value)} slotProps={{ select: { displayEmpty: true } }}>
              <MenuItem value="">All movements</MenuItem>
              <MenuItem value="IN">Received</MenuItem>
              <MenuItem value="OUT">Sold</MenuItem>
              <MenuItem value="ADJUSTMENT">Corrected</MenuItem>
            </TextField>
            <DateRange from={from} to={to} onChange={list.setFilter} />
          </FilterBar>
        ) : null}
      </Box>

      <Paper>
        {!productId ? (
          <EmptyState title="Which product?" description="Choose a product above to see every delivery, sale and correction." />
        ) : failed ? (
          <ErrorState
            title="The movements did not load"
            message={extractErrorMessage(failed)}
            onRetry={() => {
              if (productQuery.isError) void productQuery.refetch();
              if (query.isError) void query.refetch();
            }}
          />
        ) : !product || !query.data ? (
          <LoadingState variant="table" rows={6} />
        ) : (
          <>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5, px: 2, py: 1.5 }}>
              <Box sx={{ mr: 'auto' }}>
                <Typography variant="subtitle1" component="h2">{product.name}</Typography>
                <Typography sx={{ fontSize: '0.8125rem', color: 'text.secondary' }}>{product.sku}</Typography>
              </Box>
              <StockLevel quantity={product.quantity} reorderLevel={product.reorderLevel} sx={{ width: 190 }} />
              <Typography color="text.secondary">
                <Box component="strong" sx={{ color: 'text.primary' }}>{formatInteger(product.quantity)}</Box> left, reorder at {formatInteger(product.reorderLevel)}
              </Typography>
            </Box>
            {query.data.content.length === 0 ? (
              active > 0 ? (
                <EmptyState title="No movement in this period" description="Choose other dates or another kind." action={<Button variant="outlined" onClick={clear}>Clear filters</Button>} />
              ) : (
                <EmptyState title="No movement yet" description="The first delivery of this product appears here." />
              )
            ) : (
              <>
                <MovementTable label={`Stock movements of ${product.name}`} movements={query.data.content} showPerson />
                <TablePagination
                  component="div"
                  count={query.data.totalElements}
                  page={list.page}
                  rowsPerPage={list.size}
                  rowsPerPageOptions={[10, 20, 50, 100]}
                  labelRowsPerPage="Rows"
                  onPageChange={(_event, next) => list.setPage(next)}
                  onRowsPerPageChange={(event) => list.setSize(Number(event.target.value))}
                  sx={{ borderTop: '1px solid', borderColor: 'divider', color: 'text.secondary' }}
                />
              </>
            )}
          </>
        )}
      </Paper>
    </>
  );
}
