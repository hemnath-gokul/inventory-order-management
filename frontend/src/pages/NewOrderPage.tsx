import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  Grid2,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  TablePagination,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AddShoppingCartOutlinedIcon from '@mui/icons-material/AddShoppingCartOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import PersonAddOutlinedIcon from '@mui/icons-material/PersonAddOutlined';
import RemoveIcon from '@mui/icons-material/Remove';
import SearchIcon from '@mui/icons-material/Search';
import { useNavigate } from 'react-router-dom';
import { categoriesApi } from '../api/categoriesApi';
import { customersApi } from '../api/customersApi';
import { ordersApi } from '../api/ordersApi';
import { productsApi } from '../api/productsApi';
import type { CreateOrderRequest, CustomerRequest, ProductResponse } from '../api/types';
import { CustomerFormDialog } from '../components/CustomerFormDialog';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { PageHeader } from '../components/PageHeader';
import { useDebounce } from '../hooks/useDebounce';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency } from '../utils/formatters';
import { newIdempotencyKey } from '../utils/idempotency';
import { MONO_FONT_FAMILY } from '../utils/theme';

const ESTIMATED_TAX_RATE = 0.1;

export interface CartItem {
  productId: number;
  sku: string;
  name: string;
  unitPrice: number;
  maxStock: number;
  quantity: number;
}

export function NewOrderPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showSuccess, showError } = useToast();

  const [searchInput, setSearchInput] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(0);
  const debouncedSearch = useDebounce(searchInput, 300);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerId, setCustomerId] = useState<string>('');
  const [discountInput, setDiscountInput] = useState<string>('0');
  // Browsers give '' for text they cannot read, such as "10e". It must not count as no discount.
  const [discountUnreadable, setDiscountUnreadable] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const categoriesQuery = useQuery({
    queryKey: ['categories', 'lookup'],
    queryFn: () => categoriesApi.list({ page: 0, size: 100, sort: 'name,asc', active: true }),
  });

  const productsQuery = useQuery({
    queryKey: ['pos-products', page, debouncedSearch, categoryFilter],
    queryFn: () =>
      productsApi.list({
        page,
        size: 12,
        sort: 'name,asc',
        active: true,
        search: debouncedSearch || undefined,
        categoryId: categoryFilter ? Number(categoryFilter) : undefined,
      }),
  });

  const customersQuery = useQuery({
    queryKey: ['customers', 'lookup'],
    queryFn: () => customersApi.list({ page: 0, size: 100, sort: 'name,asc', active: true }),
  });

  const createCustomerMutation = useMutation({
    mutationFn: (payload: CustomerRequest) => customersApi.create(payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      setCustomerId(String(created.id));
      setQuickAddOpen(false);
      showSuccess(`Customer "${created.name}" added`);
    },
    onError: (err) => showError(extractErrorMessage(err)),
  });

  // One key per order attempt. Retrying the same cart (double click, timeout, network error) reuses
  // the key so the server returns the first order; changing the cart starts a new attempt.
  const pendingAttemptRef = useRef<{ key: string; payload: string } | null>(null);

  const createOrderMutation = useMutation({
    mutationFn: ({ payload, idempotencyKey }: { payload: CreateOrderRequest; idempotencyKey: string }) =>
      ordersApi.create(payload, idempotencyKey),
    onSuccess: (createdOrder) => {
      pendingAttemptRef.current = null;
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['pos-products'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      showSuccess(`Order ${createdOrder.orderNumber} created`);
      navigate(`/orders/${createdOrder.id}`);
    },
    onError: (err) => {
      const msg = extractErrorMessage(err, 'Unable to place order');
      setSubmitError(msg);
      showError(msg);
    },
  });

  const cartByProductId = useMemo(() => {
    const map = new Map<number, CartItem>();
    for (const item of cart) {
      map.set(item.productId, item);
    }
    return map;
  }, [cart]);

  const addToCart = (product: ProductResponse) => {
    if (product.quantity <= 0) {
      return;
    }
    setSubmitError(null);
    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product.id);
      if (existing) {
        if (existing.quantity >= product.quantity) {
          return prev;
        }
        return prev.map((item) =>
          item.productId === product.id
            ? { ...item, quantity: Math.min(product.quantity, item.quantity + 1), maxStock: product.quantity }
            : item,
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          unitPrice: product.unitPrice,
          maxStock: product.quantity,
          quantity: 1,
        },
      ];
    });
  };

  const updateCartQuantity = (productId: number, requestedQty: number) => {
    setSubmitError(null);
    setCart((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) {
          return item;
        }
        const safeQty = Number.isNaN(requestedQty)
          ? 1
          : Math.max(1, Math.min(item.maxStock, Math.floor(requestedQty)));
        return { ...item, quantity: safeQty };
      }),
    );
  };

  const removeFromCart = (productId: number) => {
    setSubmitError(null);
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart],
  );
  const parsedDiscount = discountInput.trim() === '' ? 0 : Number(discountInput);
  // Checks the number, not its text: 1e-3 has too many decimals, 5.000 does not.
  const discountTooPrecise = Number(parsedDiscount.toFixed(2)) !== parsedDiscount;
  const discountInvalid =
    discountUnreadable ||
    discountTooPrecise ||
    Number.isNaN(parsedDiscount) ||
    parsedDiscount < 0 ||
    parsedDiscount > subtotal;
  const safeDiscount = discountInvalid ? 0 : parsedDiscount;
  const taxableAmount = Math.max(0, subtotal - safeDiscount);
  const estimatedTax = Math.round(taxableAmount * ESTIMATED_TAX_RATE * 100) / 100;
  const estimatedTotal = Math.round((taxableAmount + estimatedTax) * 100) / 100;

  const handleSubmitOrder = () => {
    if (cart.length === 0 || discountInvalid) {
      return;
    }
    setSubmitError(null);
    const payload: CreateOrderRequest = {
      customerId: customerId ? Number(customerId) : null,
      items: cart.map((item) => ({ productId: item.productId, quantity: item.quantity })),
      discount: safeDiscount,
      notes: notes.trim() || undefined,
    };
    const payloadJson = JSON.stringify(payload);
    if (pendingAttemptRef.current?.payload !== payloadJson) {
      pendingAttemptRef.current = { key: newIdempotencyKey(), payload: payloadJson };
    }
    createOrderMutation.mutate({ payload, idempotencyKey: pendingAttemptRef.current.key });
  };

  const products = productsQuery.data?.content ?? [];
  const totalProducts = productsQuery.data?.totalElements ?? 0;

  return (
    <Box>
      <PageHeader
        title="New Order"
        subtitle="Select active catalog products, assign a customer, review totals, and submit."
      />

      <Grid2 container spacing={2.5} alignItems="flex-start">
        {/* Left: Searchable Product Picker */}
        <Grid2 size={{ xs: 12, lg: 7 }}>
          <Paper sx={{ p: 2, mb: 2 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} useFlexGap>
              <TextField
                size="small"
                fullWidth
                label="Search products"
                placeholder="Search by SKU or product name…"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setPage(0);
                }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                }}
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
                sx={{ minWidth: { xs: '100%', sm: 190 } }}
              >
                <MenuItem value="">All Categories</MenuItem>
                {(categoriesQuery.data?.content ?? []).map((c) => (
                  <MenuItem key={c.id} value={String(c.id)}>
                    {c.name}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>
          </Paper>

          <Paper sx={{ overflow: 'hidden' }}>
            {productsQuery.isLoading ? (
              <LoadingState variant="table" rows={6} />
            ) : productsQuery.error ? (
              <ErrorState
                message={extractErrorMessage(productsQuery.error)}
                onRetry={() => productsQuery.refetch()}
              />
            ) : products.length === 0 ? (
              <EmptyState
                title="No matching active products"
                description="Try clearing your search or category filter."
              />
            ) : (
              <>
                <Box sx={{ p: 2 }}>
                  <Grid2 container spacing={1.5}>
                    {products.map((product) => {
                      const inCartQty = cartByProductId.get(product.id)?.quantity ?? 0;
                      const outOfStock = product.quantity <= 0;
                      const atLimit = inCartQty >= product.quantity;

                      return (
                        <Grid2 key={product.id} size={{ xs: 12, sm: 6 }}>
                          <Paper
                            variant="outlined"
                            sx={{
                              p: 1.75,
                              height: '100%',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                              bgcolor: outOfStock ? '#F8FAFC' : 'background.paper',
                            }}
                          >
                            <Box>
                              <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{ fontFamily: MONO_FONT_FAMILY }}
                                >
                                  {product.sku}
                                </Typography>
                                {outOfStock ? (
                                  <Chip size="small" label="Out of stock" color="error" variant="outlined" />
                                ) : product.lowStock ? (
                                  <Chip
                                    size="small"
                                    label={`Low · ${product.quantity}`}
                                    color="warning"
                                    variant="outlined"
                                  />
                                ) : (
                                  <Chip
                                    size="small"
                                    label={`${product.quantity} in stock`}
                                    color="success"
                                    variant="outlined"
                                  />
                                )}
                              </Stack>
                              <Typography variant="subtitle2" fontWeight={600} sx={{ mt: 0.75 }}>
                                {product.name}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {product.categoryName}
                              </Typography>
                            </Box>

                            <Stack
                              direction="row"
                              justifyContent="space-between"
                              alignItems="center"
                              sx={{ mt: 1.5 }}
                            >
                              <Typography
                                variant="subtitle1"
                                fontWeight={700}
                                sx={{ fontVariantNumeric: 'tabular-nums' }}
                              >
                                {formatCurrency(product.unitPrice)}
                              </Typography>
                              <Button
                                size="small"
                                variant={inCartQty > 0 ? 'contained' : 'outlined'}
                                startIcon={<AddShoppingCartOutlinedIcon fontSize="small" />}
                                disabled={outOfStock || atLimit}
                                onClick={() => addToCart(product)}
                              >
                                {outOfStock ? 'Unavailable' : atLimit ? 'Max in cart' : inCartQty > 0 ? `Add (${inCartQty})` : 'Add'}
                              </Button>
                            </Stack>
                          </Paper>
                        </Grid2>
                      );
                    })}
                  </Grid2>
                </Box>
                <Divider />
                <TablePagination
                  component="div"
                  count={totalProducts}
                  page={page}
                  rowsPerPage={12}
                  rowsPerPageOptions={[12]}
                  onPageChange={(_e, next) => setPage(next)}
                />
              </>
            )}
          </Paper>
        </Grid2>

        {/* Right: Order Cart & Checkout */}
        <Grid2 size={{ xs: 12, lg: 5 }}>
          <Paper sx={{ p: 2.5, position: { lg: 'sticky' }, top: { lg: 84 } }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
              <Typography variant="h6">Order Cart</Typography>
              <Chip
                size="small"
                label={`${cart.reduce((acc, item) => acc + item.quantity, 0)} items`}
                variant="outlined"
              />
            </Stack>

            {submitError ? (
              <Alert severity="error" sx={{ mb: 2 }} aria-live="polite">
                {submitError}
              </Alert>
            ) : null}

            {/* Customer Selector + Quick Add */}
            <Stack direction="row" spacing={1} alignItems="flex-start" sx={{ mb: 2 }}>
              <TextField
                select
                size="small"
                label="Customer"
                fullWidth
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
              >
                <MenuItem value="">Walk-in Customer</MenuItem>
                {(customersQuery.data?.content ?? []).map((c) => (
                  <MenuItem key={c.id} value={String(c.id)}>
                    {c.name}
                    {c.email ? ` (${c.email})` : ''}
                  </MenuItem>
                ))}
              </TextField>
              <Tooltip title="Quick add customer">
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<PersonAddOutlinedIcon fontSize="small" />}
                  onClick={() => setQuickAddOpen(true)}
                  sx={{ whiteSpace: 'nowrap', height: 40, flexShrink: 0 }}
                >
                  Quick Add
                </Button>
              </Tooltip>
            </Stack>

            <Divider sx={{ mb: 2 }} />

            {cart.length === 0 ? (
              <Box sx={{ py: 4, textAlign: 'center' }}>
                <Typography variant="body2" fontWeight={600}>
                  Cart is empty
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Select products on the left to build this order.
                </Typography>
              </Box>
            ) : (
              <Stack spacing={1.5} sx={{ mb: 2, maxHeight: 320, overflowY: 'auto', pr: 0.5 }}>
                {cart.map((item) => (
                  <Box
                    key={item.productId}
                    sx={{
                      p: 1.5,
                      borderRadius: 1.5,
                      border: '1px solid',
                      borderColor: 'divider',
                      bgcolor: '#F8FAFC',
                    }}
                  >
                    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body2" fontWeight={600} noWrap>
                          {item.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY }}>
                          {item.sku} · {formatCurrency(item.unitPrice)} each · Max {item.maxStock}
                        </Typography>
                      </Box>
                      <IconButton
                        size="small"
                        color="error"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => removeFromCart(item.productId)}
                      >
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Stack>

                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 1 }}>
                      <Stack direction="row" alignItems="center" spacing={0.5}>
                        <IconButton
                          size="small"
                          aria-label={`Decrease quantity for ${item.name}`}
                          disabled={item.quantity <= 1}
                          onClick={() => updateCartQuantity(item.productId, item.quantity - 1)}
                        >
                          <RemoveIcon fontSize="small" />
                        </IconButton>
                        <TextField
                          size="small"
                          type="number"
                          aria-label={`Quantity for ${item.name}`}
                          value={item.quantity}
                          onChange={(e) => updateCartQuantity(item.productId, parseInt(e.target.value, 10))}
                          inputProps={{ min: 1, max: item.maxStock, style: { textAlign: 'center', width: 46 } }}
                        />
                        <IconButton
                          size="small"
                          aria-label={`Increase quantity for ${item.name}`}
                          disabled={item.quantity >= item.maxStock}
                          onClick={() => updateCartQuantity(item.productId, item.quantity + 1)}
                        >
                          <AddIcon fontSize="small" />
                        </IconButton>
                      </Stack>
                      <Typography variant="body2" fontWeight={700} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                        {formatCurrency(item.unitPrice * item.quantity)}
                      </Typography>
                    </Stack>
                  </Box>
                ))}
              </Stack>
            )}

            <Divider sx={{ my: 2 }} />

            <Stack spacing={1.5} sx={{ mb: 2 }}>
              <TextField
                size="small"
                label="Discount (₹)"
                type="number"
                fullWidth
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                onInput={(e) => setDiscountUnreadable((e.target as HTMLInputElement).validity.badInput)}
                error={discountInvalid}
                helperText={
                  discountTooPrecise
                    ? 'Max 2 decimals'
                    : discountInvalid
                      ? `Discount must be between ${formatCurrency(0)} and ${formatCurrency(subtotal)}`
                      : undefined
                }
                inputProps={{ min: 0, step: '0.01' }}
              />
              <TextField
                size="small"
                label="Order notes (optional)"
                fullWidth
                multiline
                minRows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                inputProps={{ maxLength: 500 }}
              />
            </Stack>

            <Stack spacing={0.75} sx={{ mb: 2 }}>
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="body2" color="text.secondary">
                  Subtotal
                </Typography>
                <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatCurrency(subtotal)}
                </Typography>
              </Stack>
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="body2" color="text.secondary">
                  Discount
                </Typography>
                <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  −{formatCurrency(safeDiscount)}
                </Typography>
              </Stack>
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="body2" color="text.secondary">
                  Est. Tax (10%)
                </Typography>
                <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatCurrency(estimatedTax)}
                </Typography>
              </Stack>
              <Divider sx={{ my: 0.5 }} />
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="subtitle1" fontWeight={700}>
                  Estimated Total
                </Typography>
                <Typography variant="subtitle1" fontWeight={700} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {formatCurrency(estimatedTotal)}
                </Typography>
              </Stack>
              <Typography variant="caption" color="text.secondary">
                Final totals are validated and computed server-side on submission.
              </Typography>
            </Stack>

            <Button
              variant="contained"
              size="large"
              fullWidth
              disabled={cart.length === 0 || discountInvalid || createOrderMutation.isPending}
              onClick={handleSubmitOrder}
            >
              {createOrderMutation.isPending ? 'Submitting Order…' : 'Place Order'}
            </Button>
          </Paper>
        </Grid2>
      </Grid2>

      <CustomerFormDialog
        open={quickAddOpen}
        loading={createCustomerMutation.isPending}
        onClose={() => setQuickAddOpen(false)}
        onSubmit={(payload) => createCustomerMutation.mutate(payload)}
      />
    </Box>
  );
}
