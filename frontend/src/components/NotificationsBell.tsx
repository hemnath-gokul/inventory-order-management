import { lazy, Suspense, useEffect, useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Box, Button, IconButton, Link, Popover, Tooltip, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import { useLocation, useNavigate } from 'react-router-dom';
import { notificationsApi } from '../api/notificationsApi';
import { productsApi } from '../api/productsApi';
import type { NotificationResponse } from '../api/types';
import { usePermissions } from '../hooks/usePermissions';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatWhen } from '../utils/formatters';
import { Choice } from './Choice';
import { EmptyState } from './EmptyState';
import { GuardedButton } from './GuardedButton';
import { Loaded } from './Loaded';
import type { ReceivedProduct } from './StockDialogs';

const ReceiveDialog = lazy(() => import('./StockDialogs').then((m) => ({ default: m.ReceiveDialog })));

/** The name of the product is already in the line above, so only the numbers are left. */
function shortMessage(message: string) {
  const found = /: (\d+) remaining \(reorder level: (\d+)\)$/.exec(message);
  return found ? `${found[1]} left, reorder at ${found[2]}` : message;
}

export function NotificationsBell() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [show, setShow] = useState<'all' | 'unread'>('all');
  const unreadOnly = show === 'unread';
  const [receiving, setReceiving] = useState<ReceivedProduct | null>(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isReadOnly, canViewAdminData } = usePermissions();
  const { showError } = useToast();
  const titleId = useId();

  const open = Boolean(anchor);

  const unreadCountQuery = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: notificationsApi.getUnreadCount,
    staleTime: 60_000,
  });

  // Refresh when the visitor changes page, not on a timer. A timer in a forgotten tab would keep the
  // free server awake all day.
  useEffect(() => {
    void queryClient.refetchQueries({ queryKey: ['notifications', 'unread-count'], stale: true });
  }, [pathname, queryClient]);

  const listQuery = useQuery({
    queryKey: ['notifications', 'list', unreadOnly],
    queryFn: () =>
      notificationsApi.list({
        unreadOnly,
        page: 0,
        size: 15,
        sort: 'createdAt,desc',
      }),
    enabled: open,
  });

  const markReadMutation = useMutation({
    mutationFn: notificationsApi.markAsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => showError(extractErrorMessage(err)),
  });

  const markAllReadMutation = useMutation({
    mutationFn: notificationsApi.markAllAsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => showError(extractErrorMessage(err)),
  });

  const receive = useMutation({
    mutationFn: (productId: number) => productsApi.get(productId),
    onSuccess: (product) => {
      setAnchor(null);
      setReceiving(product);
    },
    onError: (error) => showError(extractErrorMessage(error)),
  });

  const unreadCount = unreadCountQuery.data?.unreadCount ?? 0;

  const openPage = (item: NotificationResponse, address: string) => {
    if (!item.read && !isReadOnly) {
      markReadMutation.mutate(item.id);
    }
    setAnchor(null);
    navigate(address);
  };

  return (
    <>
      <Tooltip title="Notifications">
        <IconButton
          aria-label={`Open notifications (${unreadCount} unread)`}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={(e) => setAnchor(e.currentTarget)}
          color="inherit"
        >
          <Badge badgeContent={unreadCount} color="error" max={99} invisible={unreadCount === 0}>
            <NotificationsNoneOutlinedIcon />
          </Badge>
        </IconButton>
      </Tooltip>

      <Popover
        open={open}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            role: 'dialog',
            'aria-labelledby': titleId,
            sx: { width: 'min(400px, calc(100vw - 24px))', maxHeight: 'min(560px, calc(100vh - 80px))', display: 'flex', flexDirection: 'column' },
          },
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, pt: 1.5 }}>
          <Typography id={titleId} variant="subtitle1" component="h2" sx={{ mr: 'auto' }}>Notifications</Typography>
          {isReadOnly || unreadCount > 0 ? (
            <GuardedButton size="small" disabled={markAllReadMutation.isPending} onClick={() => markAllReadMutation.mutate()}>
              Mark all as read
            </GuardedButton>
          ) : null}
        </Box>
        <Box sx={{ px: 2, py: 1.25, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Choice label="Which notifications" value={show} options={[['all', 'All'], ['unread', 'Unread']]} onChange={setShow} />
        </Box>
        <Box sx={{ overflowY: 'auto' }}>
          <Loaded query={listQuery} rows={4}>
            {({ content }) =>
              content.length === 0 ? (
                <EmptyState
                  title={unreadOnly ? 'You have read everything' : 'Nothing is running low'}
                  description="A message appears here when a product reaches its reorder level."
                />
              ) : (
                <Box component="ul" aria-label="Notifications" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                  {content.map((item) => (
                    <Box
                      component="li"
                      key={item.id}
                      sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1.25, borderBottom: '1px solid', borderColor: 'divider', '&:last-of-type': { borderBottom: 0 } }}
                    >
                      <Box sx={{ alignSelf: 'flex-start', mt: 0.9, flex: 'none', width: 8, height: 8, borderRadius: 9, bgcolor: item.read ? 'transparent' : 'primary.main' }} />
                      <Box sx={{ mr: 'auto', minWidth: 0 }}>
                        <Link
                          component="button"
                          type="button"
                          color="inherit"
                          underline="hover"
                          onClick={() => openPage(item, `/products?product=${item.productId}`)}
                          sx={{ font: 'inherit', fontWeight: item.read ? 500 : 650, textAlign: 'left' }}
                        >
                          {item.productName}
                        </Link>
                        <Typography sx={{ fontSize: '0.875rem' }}>{shortMessage(item.message)}</Typography>
                        <Typography variant="caption" color="text.secondary">{formatWhen(item.createdAt)}{item.read ? '' : ', unread'}</Typography>
                      </Box>
                      {canViewAdminData ? (
                        <Button size="small" aria-label={`Reorder ${item.productName}`} onClick={() => openPage(item, `/reorder-suggestions?product=${item.productId}`)}>
                          Reorder
                        </Button>
                      ) : (
                        <Button size="small" aria-label={`Receive ${item.productName}`} disabled={receive.isPending} onClick={() => receive.mutate(item.productId)}>
                          Receive
                        </Button>
                      )}
                      {item.read || isReadOnly ? null : (
                        <Tooltip title="Mark as read">
                          <IconButton size="small" aria-label={`Mark ${item.productName} as read`} onClick={() => markReadMutation.mutate(item.id)}>
                            <CheckIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Box>
                  ))}
                </Box>
              )
            }
          </Loaded>
        </Box>
      </Popover>
      {receiving ? (
        <Suspense fallback={null}>
          <ReceiveDialog product={receiving} onClose={() => setReceiving(null)} />
        </Suspense>
      ) : null}
    </>
  );
}
