import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Badge,
  Box,
  Button,
  CircularProgress,
  Divider,
  FormControlLabel,
  IconButton,
  List,
  ListItemButton,
  Popover,
  Stack,
  Switch,
  Tooltip,
  Typography,
} from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { useLocation, useNavigate } from 'react-router-dom';
import { notificationsApi } from '../api/notificationsApi';
import type { NotificationResponse } from '../api/types';
import { usePermissions } from '../hooks/usePermissions';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatDateTime } from '../utils/formatters';

export function NotificationsBell() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isReadOnly } = usePermissions();
  const { showError } = useToast();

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

  const unreadCount = unreadCountQuery.data?.unreadCount ?? 0;
  const items = listQuery.data?.content ?? [];

  const handleNotificationClick = (item: NotificationResponse) => {
    if (!item.read && !isReadOnly) {
      markReadMutation.mutate(item.id);
    }
    setAnchor(null);
    navigate(`/products?search=${encodeURIComponent(item.sku)}`);
  };

  return (
    <>
      <Tooltip title="Notifications">
        <IconButton
          aria-label={`Open notifications (${unreadCount} unread)`}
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
            sx: { width: { xs: 320, sm: 380 }, maxHeight: 460, display: 'flex', flexDirection: 'column' },
          },
        }}
      >
        <Box sx={{ px: 2, py: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="subtitle2" fontWeight={700}>
              Notifications
            </Typography>
            {isReadOnly ? null : (
              <Button
                size="small"
                startIcon={<DoneAllIcon fontSize="small" />}
                disabled={unreadCount === 0 || markAllReadMutation.isPending}
                onClick={() => markAllReadMutation.mutate()}
              >
                Mark all read
              </Button>
            )}
          </Stack>
          <FormControlLabel
            sx={{ mt: 0.5, ml: 0 }}
            control={
              <Switch
                size="small"
                checked={unreadOnly}
                onChange={(e) => setUnreadOnly(e.target.checked)}
              />
            }
            label={
              <Typography variant="caption" color="text.secondary">
                Unread only
              </Typography>
            }
          />
        </Box>

        <Box sx={{ overflowY: 'auto', flexGrow: 1 }}>
          {listQuery.isLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress size={24} />
            </Box>
          ) : listQuery.isError ? (
            <Box sx={{ p: 2.5, textAlign: 'center' }}>
              <Typography variant="body2" color="error">
                {extractErrorMessage(listQuery.error, 'Could not load notifications')}
              </Typography>
            </Box>
          ) : items.length === 0 ? (
            <Box sx={{ p: 3, textAlign: 'center' }}>
              <Typography variant="body2" fontWeight={600}>
                {unreadOnly ? 'No unread alerts' : 'No notifications yet'}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Low-stock alerts appear automatically when product stock drops to its reorder threshold.
              </Typography>
            </Box>
          ) : (
            <List disablePadding>
              {items.map((item, idx) => (
                <Box key={item.id}>
                  {idx > 0 ? <Divider /> : null}
                  <ListItemButton
                    onClick={() => handleNotificationClick(item)}
                    alignItems="flex-start"
                    sx={{
                      px: 2,
                      py: 1.5,
                      bgcolor: item.read ? 'transparent' : 'rgba(15, 76, 129, 0.04)',
                    }}
                  >
                    <WarningAmberOutlinedIcon
                      fontSize="small"
                      color={item.read ? 'disabled' : 'warning'}
                      sx={{ mt: 0.25, mr: 1.5, flexShrink: 0 }}
                    />
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                        <Typography variant="body2" fontWeight={item.read ? 500 : 700} noWrap>
                          {item.productName} ({item.sku})
                        </Typography>
                        {!item.read && !isReadOnly ? (
                          <Tooltip title="Mark as read">
                            <IconButton
                              size="small"
                              aria-label={`Mark notification ${item.id} as read`}
                              onClick={(e) => {
                                e.stopPropagation();
                                markReadMutation.mutate(item.id);
                              }}
                            >
                              <CheckIcon fontSize="inherit" />
                            </IconButton>
                          </Tooltip>
                        ) : null}
                      </Stack>
                      <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.25 }}>
                        {item.message}
                      </Typography>
                      <Typography variant="caption" color="text.disabled" display="block" sx={{ mt: 0.5 }}>
                        {formatDateTime(item.createdAt)}
                      </Typography>
                    </Box>
                  </ListItemButton>
                </Box>
              ))}
            </List>
          )}
        </Box>
      </Popover>
    </>
  );
}
