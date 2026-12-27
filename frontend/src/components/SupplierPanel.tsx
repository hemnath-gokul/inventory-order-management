import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Button, Link, TableCell, TableRow, Typography } from '@mui/material';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { Link as RouterLink } from 'react-router-dom';
import { purchaseOrdersApi } from '../api/purchaseOrdersApi';
import { suppliersApi } from '../api/suppliersApi';
import { usePermissions } from '../hooks/usePermissions';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency, formatInteger } from '../utils/formatters';
import { BookTable } from './BookTable';
import { ErrorState } from './ErrorState';
import { Facts } from './Facts';
import { GuardedButton } from './GuardedButton';
import { LoadingState } from './LoadingState';
import { NameCell } from './NameCell';
import { SidePanel } from './SidePanel';
import { Soft } from './Soft';
import { StatusLabel } from './StatusLabel';
import { StockLevel } from './StockLevel';
import { SupplierFormDialog } from './SupplierFormDialog';

const SHOWN = 5;

/** One supplier beside the list: what is short, and what is on its way. */
export function SupplierPanel({ supplierId, onClose }: { supplierId: number; onClose: () => void }) {
  const { canViewAdminData } = usePermissions();
  const [editing, setEditing] = useState(false);
  const query = useQuery({ queryKey: ['suppliers', 'detail', supplierId], queryFn: () => suppliersApi.getById(supplierId) });
  const shortQuery = useQuery({
    queryKey: ['reorder-suggestions', String(supplierId)],
    queryFn: () => suppliersApi.getReorderSuggestions(supplierId),
  });
  const ordersQuery = useQuery({
    queryKey: ['purchase-orders', 'supplier', supplierId],
    queryFn: () => purchaseOrdersApi.list({ supplierId, page: 0, size: SHOWN, sort: 'createdAt,desc' }),
  });
  const supplier = query.data;
  const short = shortQuery.data ?? [];
  const count = ordersQuery.data?.totalElements ?? 0;

  return (
    <>
      <SidePanel
        open
        title={supplier?.name ?? 'Supplier'}
        subtitle={supplier ? 'Supplier' : undefined}
        onClose={onClose}
        actions={
          supplier && (canViewAdminData || short.length > 0) ? (
            <>
              {canViewAdminData ? (
                <GuardedButton variant="outlined" startIcon={<EditOutlinedIcon />} onClick={() => setEditing(true)}>Edit</GuardedButton>
              ) : null}
              {short.length > 0 ? (
                <Button variant="contained" component={RouterLink} to={`/reorder-suggestions?supplierId=${supplier.id}`}>Reorder</Button>
              ) : null}
            </>
          ) : undefined
        }
      >
        {query.isError ? (
          <ErrorState title="The supplier did not load" message={extractErrorMessage(query.error)} onRetry={() => query.refetch()} />
        ) : supplier ? (
          <>
            <div><StatusLabel status={supplier.active ? 'ACTIVE' : 'INACTIVE'} /></div>
            <Facts
              entries={[
                ['Contact', supplier.contactPerson ?? 'None'],
                ['Phone', supplier.phone ?? 'None'],
                ['Email', supplier.email ?? 'None'],
                ['Address', supplier.address ?? 'None'],
              ]}
            />
            <section aria-labelledby="supplier-stock">
              <Typography id="supplier-stock" variant="subtitle1" component="h3" sx={{ mb: 1 }}>
                {short.length === 0 ? 'Stock' : short.length === 1 ? '1 product needs stock' : `${formatInteger(short.length)} products need stock`}
              </Typography>
              {shortQuery.isError ? (
                <ErrorState title="The stock did not load" message={extractErrorMessage(shortQuery.error)} onRetry={() => shortQuery.refetch()} />
              ) : !shortQuery.data ? (
                <LoadingState variant="table" rows={2} />
              ) : short.length === 0 ? (
                <Typography color="text.secondary">All products of this supplier are above their reorder level.</Typography>
              ) : (
                <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1.5 }}>
                  {short.map((item) => (
                    <Box component="li" key={item.productId} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr) auto', gap: 1.75, alignItems: 'center' }}>
                      <span>{item.name}</span>
                      <StockLevel quantity={item.currentQuantity} reorderLevel={item.reorderLevel} />
                      <Box component="span" sx={{ fontVariantNumeric: 'tabular-nums' }}>{formatInteger(item.currentQuantity)} <Soft>/ {formatInteger(item.reorderLevel)}</Soft></Box>
                    </Box>
                  ))}
                </Box>
              )}
            </section>
            <section aria-labelledby="supplier-orders">
              <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 2, mb: 0.5 }}>
                <Typography id="supplier-orders" variant="subtitle1" component="h3">Purchase orders</Typography>
                {count > SHOWN ? <Link component={RouterLink} to={`/purchase-orders?supplier=${supplier.id}`}>All {formatInteger(count)} purchase orders</Link> : null}
              </Box>
              {ordersQuery.isError ? (
                <ErrorState title="The purchase orders did not load" message={extractErrorMessage(ordersQuery.error)} onRetry={() => ordersQuery.refetch()} />
              ) : !ordersQuery.data ? (
                <LoadingState variant="table" rows={2} />
              ) : count === 0 ? (
                <Typography color="text.secondary">No purchase order yet.</Typography>
              ) : (
                <BookTable
                  label={`Latest purchase orders for ${supplier.name}`}
                  head={
                    <TableRow>
                      <TableCell>Number</TableCell>
                      <TableCell>Status</TableCell>
                      {canViewAdminData ? <TableCell align="right">Cost</TableCell> : null}
                    </TableRow>
                  }
                >
                  {ordersQuery.data.content.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell><NameCell name={order.poNumber} to={`/purchase-orders/${order.id}?supplier=${supplier.id}`} /></TableCell>
                      <TableCell><StatusLabel status={order.status} /></TableCell>
                      {canViewAdminData ? <TableCell align="right">{formatCurrency(order.totalCost)}</TableCell> : null}
                    </TableRow>
                  ))}
                </BookTable>
              )}
            </section>
          </>
        ) : (
          <LoadingState variant="table" rows={3} />
        )}
      </SidePanel>
      {supplier && editing ? <SupplierFormDialog supplier={supplier} onClose={() => setEditing(false)} /> : null}
    </>
  );
}
