import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  IconButton,
  Link,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import AddBoxOutlinedIcon from '@mui/icons-material/AddBoxOutlined';
import CloseIcon from '@mui/icons-material/Close';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import { Controller, useForm } from 'react-hook-form';
import { Link as RouterLink } from 'react-router-dom';
import { z } from 'zod';
import { categoriesApi } from '../api/categoriesApi';
import { inventoryApi } from '../api/inventoryApi';
import type { InventoryItemResponse, MovementType, StockStatus } from '../api/types';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { PageHeader } from '../components/PageHeader';
import { usePermissions } from '../hooks/usePermissions';
import { useDebounce } from '../hooks/useDebounce';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatDateTime, toEndOfDayIso, toStartOfDayIso } from '../utils/formatters';
import { emptyAsMissing, MAX_QUANTITY, TOO_MANY } from '../utils/numberFields';
import { MONO_FONT_FAMILY } from '../utils/theme';

const receiveSchema = z.object({
  quantity: z.coerce.number().max(MAX_QUANTITY, TOO_MANY).int('Enter a whole number')
    .min(1, 'Quantity must be at least 1'),
  reason: z.string().trim().max(255, 'Max 255 characters').optional().or(z.literal('')),
});

// A number field holds text while it is being edited. The schema turns it into a number.
type ReceiveFormInput = z.input<typeof receiveSchema>;
type ReceiveFormValues = z.output<typeof receiveSchema>;

const adjustReason = z.string().trim().min(1, 'Reason is required for adjustments').max(255, 'Max 255 characters');
const DELTA_MESSAGE = 'Enter a non-zero signed delta (e.g. -2 or +5)';

// Only the visible field is checked. The other one is hidden, so nobody could correct it.
const adjustSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('target'),
    newQuantity: emptyAsMissing(
      z.coerce.number('Enter target stock quantity').max(MAX_QUANTITY, TOO_MANY).int('Enter a whole number')
        .min(0, 'Must be >= 0'),
    ),
    delta: z.unknown(),
    reason: adjustReason,
  }),
  z.object({
    mode: z.literal('delta'),
    newQuantity: z.unknown(),
    delta: emptyAsMissing(
      z.coerce.number(DELTA_MESSAGE).max(MAX_QUANTITY, TOO_MANY)
        .min(-MAX_QUANTITY, `Must not be less than -${MAX_QUANTITY}`).int('Enter a whole number').refine((delta) => delta !== 0, DELTA_MESSAGE),
    ),
    reason: adjustReason,
  }),
]);

type AdjustFormInput = z.input<typeof adjustSchema>;
type AdjustFormValues = z.output<typeof adjustSchema>;

function renderStatusChip(status: StockStatus) {
  if (status === 'OUT_OF_STOCK') {
    return <Chip size="small" label="Out" color="error" variant="outlined" />;
  }
  if (status === 'LOW') {
    return <Chip size="small" label="Low" color="warning" variant="outlined" />;
  }
  return <Chip size="small" label="In stock" color="success" variant="outlined" />;
}

function renderMovementChip(type: MovementType) {
  if (type === 'IN') {
    return <Chip size="small" label="IN" color="success" variant="outlined" />;
  }
  if (type === 'OUT') {
    return <Chip size="small" label="OUT" color="error" variant="outlined" />;
  }
  return <Chip size="small" label="ADJUSTMENT" color="warning" variant="outlined" />;
}

export function InventoryPage() {
  const { isAdmin, canWrite } = usePermissions();
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useToast();

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [sortField, setSortField] = useState('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [searchInput, setSearchInput] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const debouncedSearch = useDebounce(searchInput, 350);

  const [receiveTarget, setReceiveTarget] = useState<InventoryItemResponse | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<InventoryItemResponse | null>(null);
  const [historyTarget, setHistoryTarget] = useState<InventoryItemResponse | null>(null);

  const [historyPage, setHistoryPage] = useState(0);
  const [historySize, setHistorySize] = useState(10);
  const [movementTypeFilter, setMovementTypeFilter] = useState<string>('');
  const [historyFrom, setHistoryFrom] = useState('');
  const [historyTo, setHistoryTo] = useState('');

  const categoriesQuery = useQuery({
    queryKey: ['categories', 'lookup'],
    queryFn: () => categoriesApi.list({ page: 0, size: 100, sort: 'name,asc', active: true }),
  });

  const inventoryQuery = useQuery({
    queryKey: ['inventory', page, rowsPerPage, sortField, sortDirection, debouncedSearch, categoryFilter, statusFilter],
    queryFn: () =>
      inventoryApi.list({
        page,
        size: rowsPerPage,
        sort: `${sortField},${sortDirection}`,
        search: debouncedSearch || undefined,
        categoryId: categoryFilter ? Number(categoryFilter) : undefined,
        status: (statusFilter as StockStatus) || undefined,
      }),
  });

  const movementsQuery = useQuery({
    queryKey: [
      'inventory-movements',
      historyTarget?.productId,
      historyPage,
      historySize,
      movementTypeFilter,
      historyFrom,
      historyTo,
    ],
    queryFn: () =>
      inventoryApi.listMovements(historyTarget!.productId, {
        page: historyPage,
        size: historySize,
        sort: 'createdAt,desc',
        type: (movementTypeFilter as MovementType) || undefined,
        from: toStartOfDayIso(historyFrom),
        to: toEndOfDayIso(historyTo),
      }),
    enabled: Boolean(historyTarget),
  });

  const receiveForm = useForm<ReceiveFormInput, unknown, ReceiveFormValues>({
    resolver: zodResolver(receiveSchema),
    defaultValues: { quantity: 10, reason: '' },
  });

  const adjustForm = useForm<AdjustFormInput, unknown, AdjustFormValues>({
    resolver: zodResolver(adjustSchema),
    defaultValues: { mode: 'target', newQuantity: 0, delta: 0, reason: '' },
  });

  const adjustMode = adjustForm.watch('mode');
  const watchedNewQty = adjustForm.watch('newQuantity');
  const watchedDelta = adjustForm.watch('delta');

  const invalidateStockQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['inventory'] });
    queryClient.invalidateQueries({ queryKey: ['inventory-movements'] });
    queryClient.invalidateQueries({ queryKey: ['products'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const receiveMutation = useMutation({
    mutationFn: (values: ReceiveFormValues) =>
      inventoryApi.receive({
        productId: receiveTarget!.productId,
        quantity: values.quantity,
        reason: values.reason || undefined,
      }),
    onSuccess: (movement) => {
      invalidateStockQueries();
      showSuccess(`Received ${movement.quantity} units for ${movement.sku}`);
      setReceiveTarget(null);
    },
    onError: (err) => showError(extractErrorMessage(err)),
  });

  const adjustMutation = useMutation({
    mutationFn: (values: AdjustFormValues) =>
      inventoryApi.adjust({
        productId: adjustTarget!.productId,
        newQuantity: values.mode === 'target' ? values.newQuantity : undefined,
        delta: values.mode === 'delta' ? values.delta : undefined,
        reason: values.reason,
        expectedVersion: adjustTarget!.version,
      }),
    onSuccess: (movement) => {
      invalidateStockQueries();
      showSuccess(`Adjusted ${movement.sku} stock to ${movement.quantityAfter}`);
      setAdjustTarget(null);
    },
    onError: (err) => showError(extractErrorMessage(err)),
  });

  const openReceiveDialog = (item: InventoryItemResponse) => {
    setReceiveTarget(item);
    receiveForm.reset({ quantity: 10, reason: '' });
  };

  const openAdjustDialog = (item: InventoryItemResponse) => {
    setAdjustTarget(item);
    adjustForm.reset({ mode: 'target', newQuantity: item.quantity, delta: 0, reason: '' });
  };

  const openHistoryDrawer = (item: InventoryItemResponse) => {
    setHistoryTarget(item);
    setHistoryPage(0);
    setMovementTypeFilter('');
    setHistoryFrom('');
    setHistoryTo('');
  };

  const handleSortChange = (field: string) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
    setPage(0);
  };

  const previewResultingQty =
    adjustTarget === null
      ? null
      : adjustMode === 'target'
        ? watchedNewQty === '' || watchedNewQty === undefined
          ? null
          : Number(watchedNewQty)
        : watchedDelta === '' || watchedDelta === undefined
          ? null
          : adjustTarget.quantity + Number(watchedDelta);

  const columns: DataTableColumn<InventoryItemResponse>[] = [
    {
      id: 'sku',
      label: 'SKU',
      sortField: 'sku',
      render: (item) => (
        <Typography variant="body2" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 500 }}>
          {item.sku}
        </Typography>
      ),
    },
    {
      id: 'name',
      label: 'Product',
      sortField: 'name',
      render: (item) => (
        <Typography variant="body2" fontWeight={600}>
          {item.name}
        </Typography>
      ),
    },
    {
      id: 'categoryName',
      label: 'Category',
      render: (item) => item.categoryName,
    },
    {
      id: 'quantity',
      label: 'On Hand',
      sortField: 'quantity',
      numeric: true,
      render: (item) => item.quantity,
    },
    {
      id: 'reorderLevel',
      label: 'Reorder Level',
      sortField: 'reorderLevel',
      numeric: true,
      render: (item) => item.reorderLevel,
    },
    {
      id: 'status',
      label: 'Status',
      render: (item) => renderStatusChip(item.status),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      minWidth: isAdmin ? 220 : canWrite ? 150 : 80,
      render: (item) => (
        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
          {canWrite ? (
            <Button
              size="small"
              variant="outlined"
              startIcon={<AddBoxOutlinedIcon fontSize="small" />}
              onClick={() => openReceiveDialog(item)}
            >
              Receive
            </Button>
          ) : null}
          {isAdmin ? (
            <Button
              size="small"
              variant="outlined"
              color="secondary"
              startIcon={<TuneOutlinedIcon fontSize="small" />}
              onClick={() => openAdjustDialog(item)}
            >
              Adjust
            </Button>
          ) : null}
          <Tooltip title="Movement history">
            <IconButton
              size="small"
              aria-label={`View movements for ${item.name}`}
              onClick={() => openHistoryDrawer(item)}
            >
              <HistoryOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      ),
    },
  ];

  return (
    <Box>
      <PageHeader
        title="Inventory"
        subtitle="Monitor real-time stock thresholds, receive deliveries, adjust counts, and inspect movement audits."
      />

      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={2}
          useFlexGap
          alignItems={{ md: 'center' }}
          flexWrap="wrap"
        >
          <TextField
            size="small"
            label="Search inventory"
            placeholder="Search by SKU or product name…"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: { xs: '100%', md: 240 } }}
          />
          <TextField
            select
            size="small"
            label="Category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: { xs: '100%', md: 180 } }}
          >
            <MenuItem value="">All Categories</MenuItem>
            {(categoriesQuery.data?.content ?? []).map((c) => (
              <MenuItem key={c.id} value={String(c.id)}>
                {c.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Stock Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: { xs: '100%', md: 170 } }}
          >
            <MenuItem value="">All Statuses</MenuItem>
            <MenuItem value="IN_STOCK">In stock</MenuItem>
            <MenuItem value="LOW">Low</MenuItem>
            <MenuItem value="OUT_OF_STOCK">Out of stock</MenuItem>
          </TextField>
        </Stack>
      </Paper>

      <DataTable
        columns={columns}
        rows={inventoryQuery.data?.content ?? []}
        rowKey={(row) => row.productId}
        totalElements={inventoryQuery.data?.totalElements ?? 0}
        page={page}
        rowsPerPage={rowsPerPage}
        sortField={sortField}
        sortDirection={sortDirection}
        loading={inventoryQuery.isLoading}
        error={inventoryQuery.error ? extractErrorMessage(inventoryQuery.error) : null}
        onRetry={() => inventoryQuery.refetch()}
        onPageChange={setPage}
        onRowsPerPageChange={(size) => {
          setRowsPerPage(size);
          setPage(0);
        }}
        onSortChange={handleSortChange}
        emptyTitle="No inventory records found"
        emptyDescription="Try clearing the search query or status filters."
      />

      {/* Receive Stock Dialog */}
      <Dialog
        open={Boolean(receiveTarget)}
        onClose={() => !receiveMutation.isPending && setReceiveTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Receive Stock</DialogTitle>
        <Box
          component="form"
          onSubmit={receiveForm.handleSubmit((vals) => receiveMutation.mutate(vals))}
          noValidate
        >
          <DialogContent>
            {receiveTarget ? (
              <Box sx={{ mb: 2, p: 1.5, bgcolor: '#F8FAFC', borderRadius: 1, border: '1px solid #E2E8F0' }}>
                <Typography variant="subtitle2" fontWeight={700}>
                  {receiveTarget.name}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY }}>
                  {receiveTarget.sku} · Current stock: {receiveTarget.quantity}
                </Typography>
              </Box>
            ) : null}
            <Stack spacing={2}>
              <TextField
                label="Quantity to receive"
                type="number"
                fullWidth
                autoFocus
                error={Boolean(receiveForm.formState.errors.quantity)}
                helperText={receiveForm.formState.errors.quantity?.message}
                {...receiveForm.register('quantity')}
              />
              <TextField
                label="Reason / reference note (optional)"
                fullWidth
                placeholder="e.g. Supplier delivery #PO-104…"
                error={Boolean(receiveForm.formState.errors.reason)}
                helperText={receiveForm.formState.errors.reason?.message}
                {...receiveForm.register('reason')}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setReceiveTarget(null)} disabled={receiveMutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={receiveMutation.isPending}>
              {receiveMutation.isPending ? 'Receiving…' : 'Confirm Receipt'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Adjust Stock Dialog (ADMIN only) */}
      <Dialog
        open={Boolean(adjustTarget)}
        onClose={() => !adjustMutation.isPending && setAdjustTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Adjust Stock</DialogTitle>
        <Box
          component="form"
          onSubmit={adjustForm.handleSubmit((vals) => adjustMutation.mutate(vals))}
          noValidate
        >
          <DialogContent>
            {adjustTarget ? (
              <Box sx={{ mb: 2, p: 1.5, bgcolor: '#F8FAFC', borderRadius: 1, border: '1px solid #E2E8F0' }}>
                <Typography variant="subtitle2" fontWeight={700}>
                  {adjustTarget.name}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY }}>
                  {adjustTarget.sku} · Current stock: {adjustTarget.quantity}
                  {previewResultingQty !== null && !Number.isNaN(previewResultingQty)
                    ? ` → Resulting: ${previewResultingQty}`
                    : ''}
                </Typography>
              </Box>
            ) : null}

            <Stack spacing={2}>
              <Controller
                name="mode"
                control={adjustForm.control}
                render={({ field }) => (
                  <ToggleButtonGroup
                    exclusive
                    size="small"
                    fullWidth
                    value={field.value}
                    onChange={(_e, next) => {
                      if (next) {
                        field.onChange(next);
                      }
                    }}
                  >
                    <ToggleButton value="target">Target Quantity</ToggleButton>
                    <ToggleButton value="delta">Signed Delta (+/-)</ToggleButton>
                  </ToggleButtonGroup>
                )}
              />

              {adjustMode === 'target' ? (
                <TextField
                  label="New target quantity"
                  type="number"
                  fullWidth
                  error={Boolean(adjustForm.formState.errors.newQuantity)}
                  helperText={adjustForm.formState.errors.newQuantity?.message}
                  {...adjustForm.register('newQuantity')}
                />
              ) : (
                <TextField
                  label="Stock delta (e.g. -2 or 5)"
                  type="number"
                  fullWidth
                  error={Boolean(adjustForm.formState.errors.delta)}
                  helperText={adjustForm.formState.errors.delta?.message}
                  {...adjustForm.register('delta')}
                />
              )}

              <TextField
                label="Reason (required)"
                fullWidth
                multiline
                minRows={2}
                placeholder="Cycle count reconciliation, damaged goods…"
                error={Boolean(adjustForm.formState.errors.reason)}
                helperText={adjustForm.formState.errors.reason?.message}
                {...adjustForm.register('reason')}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setAdjustTarget(null)} disabled={adjustMutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={adjustMutation.isPending}>
              {adjustMutation.isPending ? 'Saving…' : 'Apply Adjustment'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Movement History Drawer */}
      <Drawer
        anchor="right"
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        slotProps={{
          paper: { sx: { width: { xs: '100%', sm: 680 }, maxWidth: '100%' } },
        }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <Box sx={{ p: 2.5, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Box>
              <Typography variant="h6">Stock Movement History</Typography>
              {historyTarget ? (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                  <strong>{historyTarget.name}</strong> ({historyTarget.sku}) · On hand: {historyTarget.quantity}
                </Typography>
              ) : null}
            </Box>
            <IconButton aria-label="Close movement history" onClick={() => setHistoryTarget(null)}>
              <CloseIcon />
            </IconButton>
          </Box>
          <Divider />

          <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} useFlexGap flexWrap="wrap">
              <TextField
                select
                size="small"
                label="Type"
                value={movementTypeFilter}
                onChange={(e) => {
                  setMovementTypeFilter(e.target.value);
                  setHistoryPage(0);
                }}
                sx={{ minWidth: 140 }}
              >
                <MenuItem value="">All Types</MenuItem>
                <MenuItem value="IN">IN</MenuItem>
                <MenuItem value="OUT">OUT</MenuItem>
                <MenuItem value="ADJUSTMENT">ADJUSTMENT</MenuItem>
              </TextField>
              <TextField
                size="small"
                type="date"
                label="From"
                InputLabelProps={{ shrink: true }}
                value={historyFrom}
                onChange={(e) => {
                  setHistoryFrom(e.target.value);
                  setHistoryPage(0);
                }}
              />
              <TextField
                size="small"
                type="date"
                label="To"
                InputLabelProps={{ shrink: true }}
                value={historyTo}
                onChange={(e) => {
                  setHistoryTo(e.target.value);
                  setHistoryPage(0);
                }}
              />
            </Stack>
          </Box>

          <Box sx={{ flexGrow: 1, overflowY: 'auto' }}>
            {movementsQuery.isLoading ? (
              <LoadingState variant="table" rows={5} />
            ) : movementsQuery.error ? (
              <ErrorState
                message={extractErrorMessage(movementsQuery.error)}
                onRetry={() => movementsQuery.refetch()}
              />
            ) : (movementsQuery.data?.content.length ?? 0) === 0 ? (
              <EmptyState
                title="No stock movements recorded"
                description="Stock receipts, sales deductions, and adjustments for this product appear here."
              />
            ) : (
              <TableContainer>
                <Table size="small" aria-label="Stock movement history table">
                  <TableHead>
                    <TableRow>
                      <TableCell>When</TableCell>
                      <TableCell>Type</TableCell>
                      <TableCell align="right">Qty</TableCell>
                      <TableCell align="right">Before → After</TableCell>
                      <TableCell>Reason / Ref</TableCell>
                      <TableCell>By</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(movementsQuery.data?.content ?? []).map((m) => (
                      <TableRow key={m.id} hover>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(m.createdAt)}</TableCell>
                        <TableCell>{renderMovementChip(m.type)}</TableCell>
                        <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                          {m.quantity}
                        </TableCell>
                        <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                          {m.quantityBefore} → {m.quantityAfter}
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">{m.reason || '—'}</Typography>
                          {m.referenceType === 'ORDER' && m.referenceId ? (
                            <Link
                              component={RouterLink}
                              to={`/orders/${m.referenceId}`}
                              variant="caption"
                              underline="hover"
                              onClick={() => setHistoryTarget(null)}
                            >
                              Order #{m.referenceId}
                            </Link>
                          ) : m.referenceType && m.referenceId ? (
                            <Typography variant="caption" color="text.secondary" display="block">
                              {m.referenceType} #{m.referenceId}
                            </Typography>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <Typography variant="caption" color="text.secondary">
                            {m.createdByEmail}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Box>

          {movementsQuery.data && movementsQuery.data.totalElements > 0 ? (
            <Box sx={{ borderTop: '1px solid', borderColor: 'divider' }}>
              <TablePagination
                component="div"
                count={movementsQuery.data.totalElements}
                page={historyPage}
                rowsPerPage={historySize}
                rowsPerPageOptions={[10, 20, 50]}
                onPageChange={(_e, next) => setHistoryPage(next)}
                onRowsPerPageChange={(e) => {
                  setHistorySize(parseInt(e.target.value, 10));
                  setHistoryPage(0);
                }}
              />
            </Box>
          ) : null}
        </Box>
      </Drawer>
    </Box>
  );
}
