import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Link, Typography } from '@mui/material';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import { Link as RouterLink } from 'react-router-dom';
import { inventoryApi } from '../api/inventoryApi';
import { productsApi } from '../api/productsApi';
import type { ProductResponse } from '../api/types';
import { usePermissions } from '../hooks/usePermissions';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency, formatInteger } from '../utils/formatters';
import { stockStatus } from '../utils/stock';
import { ErrorState } from './ErrorState';
import { Facts } from './Facts';
import { GuardedButton } from './GuardedButton';
import { LoadingState } from './LoadingState';
import { MovementTable } from './MovementTable';
import { ProductFormDialog } from './ProductFormDialog';
import { SidePanel } from './SidePanel';
import { StatusLabel } from './StatusLabel';
import { AdjustDialog, ReceiveDialog } from './StockDialogs';
import { StockLevel } from './StockLevel';

const SHOWN = 5;

/** Everything about one product, beside the list. */
export function ProductPanel({ productId, onClose }: { productId: number | null; onClose: () => void }) {
  const { canViewAdminData } = usePermissions();
  const [form, setForm] = useState<'edit' | 'receive' | 'adjust' | null>(null);
  const query = useQuery({
    queryKey: ['products', 'detail', productId],
    queryFn: () => productsApi.get(productId!),
    enabled: productId !== null,
  });
  const movementsQuery = useQuery({
    queryKey: ['inventory-movements', productId, 'latest'],
    queryFn: () => inventoryApi.listMovements(productId!, { page: 0, size: SHOWN, sort: 'createdAt,desc' }),
    enabled: productId !== null,
  });
  const product = query.data;
  const close = () => setForm(null);

  return (
    <>
      <SidePanel
        open={productId !== null}
        title={product?.name ?? 'Product'}
        subtitle={product?.sku}
        onClose={onClose}
        actions={
          product?.active ? (
            <>
              {canViewAdminData ? (
                <GuardedButton variant="outlined" startIcon={<EditOutlinedIcon />} onClick={() => setForm('edit')}>Edit</GuardedButton>
              ) : null}
              <GuardedButton variant={canViewAdminData ? 'outlined' : 'contained'} startIcon={<LocalShippingOutlinedIcon />} onClick={() => setForm('receive')}>
                Receive stock
              </GuardedButton>
              {canViewAdminData ? (
                <GuardedButton variant="contained" onClick={() => setForm('adjust')}>Adjust stock</GuardedButton>
              ) : null}
            </>
          ) : undefined
        }
      >
        {query.isError ? (
          <ErrorState title="The product did not load" message={extractErrorMessage(query.error)} onRetry={() => query.refetch()} />
        ) : product ? (
          <Details product={product} withCost={canViewAdminData} />
        ) : (
          <LoadingState variant="table" rows={3} />
        )}
        {product ? (
          <section aria-labelledby="product-movements">
            <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 2, mb: 0.5 }}>
              <Typography id="product-movements" variant="subtitle1" component="h3">Stock movements</Typography>
              <Link component={RouterLink} to={`/inventory/movements?product=${product.id}`}>All movements</Link>
            </Box>
            {movementsQuery.isError ? (
              <ErrorState title="The movements did not load" message={extractErrorMessage(movementsQuery.error)} onRetry={() => movementsQuery.refetch()} />
            ) : movementsQuery.data?.content.length === 0 ? (
              <Typography color="text.secondary">No movement yet. The first delivery appears here.</Typography>
            ) : movementsQuery.data ? (
              <MovementTable label={`Latest stock movements of ${product.name}`} movements={movementsQuery.data.content} />
            ) : (
              <LoadingState variant="table" rows={3} />
            )}
          </section>
        ) : null}
      </SidePanel>
      {product && form === 'edit' ? <ProductFormDialog product={product} onClose={close} /> : null}
      {product && form === 'receive' ? <ReceiveDialog product={product} onClose={close} /> : null}
      {product && form === 'adjust' ? <AdjustDialog product={product} onClose={close} /> : null}
    </>
  );
}

function Details({ product, withCost }: { product: ProductResponse; withCost: boolean }) {
  const { quantity, reorderLevel, costPrice } = product;
  const above = quantity - reorderLevel;
  return (
    <>
      <Box sx={{ p: 2, borderRadius: 1.5, bgcolor: 'surface.sunk' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 1.75 }}>
          <span>
            <Typography component="strong" variant="h4" sx={{ fontVariantNumeric: 'tabular-nums' }}>{formatInteger(quantity)}</Typography> left
          </span>
          <StatusLabel status={product.active ? stockStatus(quantity, reorderLevel) : 'INACTIVE'} />
        </Box>
        <StockLevel quantity={quantity} reorderLevel={reorderLevel} height={14} />
        <Typography sx={{ mt: 1.75, fontSize: '0.8125rem', color: 'text.secondary' }}>
          {reorderLevel === 0
            ? 'No reorder level is set.'
            : above > 0
              ? `${formatInteger(above)} above the reorder level of ${formatInteger(reorderLevel)}.`
              : above === 0
                ? `At the reorder level of ${formatInteger(reorderLevel)}. Time to order more.`
                : `${formatInteger(-above)} below the reorder level of ${formatInteger(reorderLevel)}. Time to order more.`}
        </Typography>
      </Box>
      <Facts
        entries={[
          ['Price', formatCurrency(product.unitPrice)],
          withCost ? ['Cost', costPrice === null ? 'Not known' : formatCurrency(costPrice)] : null,
          ['Category', product.categoryName],
          ['Supplier', product.supplierName ?? 'None'],
          withCost ? ['Value at cost', costPrice === null ? 'Not known' : formatCurrency(costPrice * quantity)] : null,
        ]}
      />
      {product.description ? <Typography sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{product.description}</Typography> : null}
    </>
  );
}
