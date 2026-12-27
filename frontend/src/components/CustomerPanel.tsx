import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Link, TableCell, TableRow, Typography } from '@mui/material';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { Link as RouterLink } from 'react-router-dom';
import { customersApi } from '../api/customersApi';
import { ordersApi } from '../api/ordersApi';
import { usePermissions } from '../hooks/usePermissions';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency, formatInteger, formatWhen } from '../utils/formatters';
import { BookTable } from './BookTable';
import { CustomerFormDialog } from './CustomerFormDialog';
import { ErrorState } from './ErrorState';
import { Facts } from './Facts';
import { GuardedButton } from './GuardedButton';
import { LoadingState } from './LoadingState';
import { NameCell } from './NameCell';
import { SidePanel } from './SidePanel';
import { StatusLabel } from './StatusLabel';

const SHOWN = 5;

/** One customer beside the list, with the latest orders. */
export function CustomerPanel({ customerId, onClose }: { customerId: number; onClose: () => void }) {
  const { canViewAdminData: seesAllOrders } = usePermissions();
  const [editing, setEditing] = useState(false);
  const query = useQuery({ queryKey: ['customers', 'detail', customerId], queryFn: () => customersApi.getById(customerId) });
  const ordersQuery = useQuery({
    queryKey: ['orders', 'customer', customerId],
    queryFn: () => ordersApi.list({ customerId, page: 0, size: SHOWN, sort: 'createdAt,desc' }),
  });
  const customer = query.data;
  const count = ordersQuery.data?.totalElements ?? 0;

  return (
    <>
      <SidePanel
        open
        title={customer?.name ?? 'Customer'}
        subtitle={customer ? 'Customer' : undefined}
        onClose={onClose}
        actions={customer ? <GuardedButton variant="outlined" startIcon={<EditOutlinedIcon />} onClick={() => setEditing(true)}>Edit</GuardedButton> : undefined}
      >
        {query.isError ? (
          <ErrorState title="The customer did not load" message={extractErrorMessage(query.error)} onRetry={() => query.refetch()} />
        ) : customer ? (
          <>
            <div><StatusLabel status={customer.active ? 'ACTIVE' : 'INACTIVE'} /></div>
            <Facts entries={[['Email', customer.email ?? 'None'], ['Phone', customer.phone ?? 'None'], ['Address', customer.address ?? 'None']]} />
            <section aria-labelledby="customer-orders">
              <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 2, mb: 0.5 }}>
                <Typography id="customer-orders" variant="subtitle1" component="h3">{seesAllOrders ? 'Orders' : 'Orders you created'}</Typography>
                {count > 0 ? (
                  <Link component={RouterLink} to={`/orders?customer=${customer.id}`}>{count === 1 ? 'Show in orders' : `All ${formatInteger(count)} orders`}</Link>
                ) : null}
              </Box>
              {ordersQuery.isError ? (
                <ErrorState title="The orders did not load" message={extractErrorMessage(ordersQuery.error)} onRetry={() => ordersQuery.refetch()} />
              ) : !ordersQuery.data ? (
                <LoadingState variant="table" rows={3} />
              ) : count === 0 ? (
                <Typography color="text.secondary">No order yet.</Typography>
              ) : (
                <BookTable
                  label={`Latest orders of ${customer.name}`}
                  head={
                    <TableRow>
                      <TableCell>Order</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell align="right">Total</TableCell>
                    </TableRow>
                  }
                >
                  {ordersQuery.data.content.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell><NameCell name={order.orderNumber} note={formatWhen(order.createdAt)} to={`/orders/${order.id}?customer=${customer.id}`} /></TableCell>
                      <TableCell><StatusLabel status={order.status} /></TableCell>
                      <TableCell align="right">{formatCurrency(order.total)}</TableCell>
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
      {customer && editing ? <CustomerFormDialog customer={customer} onClose={() => setEditing(false)} /> : null}
    </>
  );
}
