import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Box, Button, Drawer, MenuItem, Paper, TablePagination, TextField } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { productsApi } from '../api/productsApi';
import { Basket } from '../components/Basket';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { FilterBar } from '../components/FilterBar';
import { LoadingState } from '../components/LoadingState';
import { PageHeader } from '../components/PageHeader';
import { ProductTiles } from '../components/ProductTiles';
import { SearchSelect } from '../components/SearchSelect';
import { UnansweredOrderNotice } from '../components/UnansweredOrderNotice';
import { useListParams } from '../hooks/useListParams';
import { useNewOrder } from '../hooks/useNewOrder';
import { useWindowSize } from '../hooks/useWindowSize';
import { itemCount, quantityOf } from '../utils/basket';
import { emptyList } from '../utils/emptyList';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency } from '../utils/formatters';
import { activeCategories } from '../utils/selectSources';

const FILTERS = ['search', 'category', 'stock'] as const;
const PER_PAGE = 24;

export function NewOrderPage() {
  const { isPhone } = useWindowSize();
  const [sheetOpen, setSheetOpen] = useState(false);
  const list = useListParams(FILTERS, { sortField: 'name', sortDirection: 'asc' });
  const { search, category, stock } = list.filters;

  const query = useQuery({
    queryKey: ['pos-products', list.page, search, category, stock],
    queryFn: () =>
      productsApi.list({
        page: list.page,
        size: PER_PAGE,
        sort: 'name,asc',
        active: true,
        search: search || undefined,
        categoryId: category ? Number(category) : undefined,
        lowStockOnly: stock === 'low' || undefined,
      }),
    placeholderData: keepPreviousData,
  });
  const order = useNewOrder(async () => {
    const shown = await query.refetch();
    return shown.isError ? [] : (shown.data?.content ?? []);
  });
  const { basket, totals } = order;
  const inBasket = new Map(basket.map((item) => [item.productId, quantityOf(item)]));
  const products = query.data?.content ?? [];
  const total = totals.incomplete ? '—' : formatCurrency(totals.total);

  const { emptyTitle, emptyDescription, emptyAction } = emptyList('product', list, search, {
    title: 'No products to sell yet',
    description: 'Add a product and receive stock for it first.',
    action: <Button variant="outlined" component={RouterLink} to="/products">Products and stock</Button>,
  });

  return (
    <Box sx={{ pb: isPhone && basket.length > 0 ? 8 : 0 }}>
      <PageHeader title="New order" subtitle="Choose a product to add one to the basket." />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 310px', lg: 'minmax(0, 1fr) 356px' }, gap: 2.5, alignItems: 'start' }}>
        <section aria-label="Products">
          {isPhone && order.unanswered ? (
            <Box sx={{ mb: 1.5 }}>
              <UnansweredOrderNotice changed={order.wouldBeSecond} disabled={order.isPlacing} onRestore={order.restoreUnanswered} onSaved={order.startOver} />
            </Box>
          ) : null}
          <FilterBar
            search={{ label: 'Name or product code', value: search, onChange: (value) => list.setFilter('search', value) }}
            active={list.activeFilters - (search ? 1 : 0)}
            onClear={list.clearFilters}
          >
            <SearchSelect source={activeCategories} size="small" label="Category" emptyLabel="All categories" value={category} onChange={(id) => list.setFilter('category', id)} />
            <TextField select size="small" label="Stock" value={stock === 'low' ? 'low' : ''} onChange={(event) => list.setFilter('stock', event.target.value)} slotProps={{ select: { displayEmpty: true } }}>
              <MenuItem value="">Any stock level</MenuItem>
              <MenuItem value="low">Needs stock</MenuItem>
            </TextField>
          </FilterBar>
          {query.isLoading ? (
            <Paper><LoadingState variant="table" rows={6} /></Paper>
          ) : query.isError ? (
            <Paper><ErrorState title="The products did not load" message={extractErrorMessage(query.error)} onRetry={() => query.refetch()} /></Paper>
          ) : products.length === 0 ? (
            <Paper><EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} /></Paper>
          ) : (
            <Box aria-busy={query.isPlaceholderData} sx={{ opacity: query.isPlaceholderData ? 0.6 : 1, pt: 1 }}>
              <ProductTiles products={products} inBasket={(id) => inBasket.get(id) ?? 0} onAdd={order.add} />
              {(query.data?.totalElements ?? 0) > PER_PAGE ? (
                <TablePagination
                  component="div"
                  count={query.data?.totalElements ?? 0}
                  page={list.page}
                  rowsPerPage={PER_PAGE}
                  rowsPerPageOptions={[]}
                  onPageChange={(_event, next) => list.setPage(next)}
                  sx={{ color: 'text.secondary' }}
                />
              ) : null}
            </Box>
          )}
        </section>

        {isPhone ? null : (
          <Paper
            component="aside"
            aria-label="Basket"
            sx={{
              position: 'sticky', top: 71, maxHeight: 'calc(100vh - 85px)', display: 'flex', flexDirection: 'column', overflowY: 'auto',
              '@media (max-height: 460px)': { position: 'static', maxHeight: 'none' },
            }}
          >
            <Basket order={order} />
          </Paper>
        )}
      </Box>

      {isPhone ? (
        <>
          {basket.length > 0 ? (
            <Box
              sx={{
                position: 'fixed', inset: 'auto 0 calc(61px + env(safe-area-inset-bottom))', zIndex: 1090, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2,
                px: 1.75, py: 1, bgcolor: 'background.paper', borderTop: '1px solid', borderColor: 'divider', boxShadow: 'shadow.menu',
                '@media (max-height: 460px)': { position: 'static', mt: 2 },
              }}
            >
              <Box role="status" sx={{ lineHeight: 1.25, fontVariantNumeric: 'tabular-nums' }}>
                <Box component="span" sx={{ display: 'block', fontSize: '0.8125rem', color: 'text.secondary' }}>{itemCount(totals.items)}</Box>
                <Box component="strong" sx={{ fontSize: '1.2rem', fontWeight: 650, letterSpacing: '-0.02em' }}>{total}</Box>
              </Box>
              <Button variant="contained" size="large" aria-haspopup="dialog" onClick={() => setSheetOpen(true)}>Review basket</Button>
            </Box>
          ) : null}
          <Drawer
            anchor="bottom"
            open={sheetOpen}
            onClose={() => setSheetOpen(false)}
            slotProps={{
              paper: {
                role: 'dialog', 'aria-modal': true, 'aria-label': 'Basket',
                sx: { maxHeight: '92dvh', display: 'flex', flexDirection: 'column', border: 0, borderRadius: '14px 14px 0 0', pb: 'env(safe-area-inset-bottom)' },
              },
            }}
          >
            <Basket order={order} />
            <Button onClick={() => setSheetOpen(false)} sx={{ mx: 2, mb: 1.5, flex: 'none' }}>Back to the products</Button>
          </Drawer>
        </>
      ) : null}

      <ConfirmDialog
        open={order.asksForSecond}
        title="Place a second order?"
        message="Your last order may have been saved. This one would come in addition, and take stock again."
        confirmLabel="Place second order"
        confirmColor="warning"
        onConfirm={() => order.place(true)}
        onCancel={order.dropSecond}
      />
    </Box>
  );
}
