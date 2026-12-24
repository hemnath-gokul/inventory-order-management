import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  FormHelperText,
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
import { isAxiosError } from 'axios';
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
/** A big cart must not flood the small server with requests. */
const LOOKUPS_AT_ONCE = 5;

interface CartItem {
  productId: number;
  sku: string;
  name: string;
  unitPrice: number;
  maxStock: number;
  /** False when the product was taken out of the catalog while it was in the cart. */
  active: boolean;
  /** Exactly what stands in the field. It may be empty or wrong while someone is typing. */
  typedQuantity: string;
  /** Browsers give '' for text they cannot read, such as "2e". That is not the same as empty. */
  unreadable: boolean;
}

/** What is wrong with the typed quantity, or null when it can be ordered. */
function quantityError(item: CartItem): string | null {
  const quantity = Number(item.typedQuantity);
  if (!item.active) return 'No longer for sale';
  if (item.unreadable) return 'Enter a whole number';
  if (item.typedQuantity.trim() === '') return 'Enter a quantity';
  if (!Number.isInteger(quantity)) return 'Enter a whole number';
  if (quantity < 1) return 'Must be at least 1';
  if (quantity > item.maxStock) return item.maxStock > 0 ? `Only ${item.maxStock} in stock` : 'Out of stock';
  return null;
}

/** One more or one less, always inside the allowed range. An empty field counts as 0. */
function stepQuantity(item: CartItem, step: 1 | -1): CartItem {
  const quantity = Number(item.typedQuantity);
  const next = step > 0 ? Math.floor(quantity) + 1 : Math.ceil(quantity) - 1;
  return {
    ...item,
    typedQuantity: String(Math.max(1, Math.min(item.maxStock, next))),
    unreadable: false,
  };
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
  const pendingAttemptRef = useRef<{ key: string; payload: string; mayExist: boolean } | null>(null);
  // Known at once, while the button is only disabled with the next drawing. A double click is faster.
  const submittingRef = useRef(false);
  const submissionsRef = useRef(0);

  /**
   * Someone else may have bought the stock. The limits change, the typed quantities do not.
   * The shown page is loaded again anyway. Only products that are not on it need a request of their own.
   */
  const refreshCartLimits = async (productIds: number[]) => {
    const submission = submissionsRef.current;
    const shown = await productsQuery.refetch();
    const latest = new Map((shown.isError ? [] : (shown.data?.content ?? [])).map((product) => [product.id, product]));
    const hidden = productIds.filter((id) => !latest.has(id));
    for (let i = 0; i < hidden.length; i += LOOKUPS_AT_ONCE) {
      const answers = await Promise.allSettled(hidden.slice(i, i + LOOKUPS_AT_ONCE).map((id) => productsApi.get(id)));
      for (const answer of answers) {
        if (answer.status === 'fulfilled') latest.set(answer.value.id, answer.value);
      }
    }
    // A newer order may have taken this stock itself. Its lower limit would block the repeat of that order.
    if (submission !== submissionsRef.current) {
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        const product = latest.get(item.productId);
        return product ? { ...item, active: product.active, maxStock: product.active ? product.quantity : 0 } : item;
      }),
    );
  };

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
    onError: (err, { payload }) => {
      const msg = extractErrorMessage(err, 'Unable to place order');
      setSubmitError(msg);
      // 409 is too little stock, 400 a product that is no longer sold.
      const refused = isAxiosError(err) && [400, 409].includes(err.response?.status ?? 0);
      const attempt = pendingAttemptRef.current;
      if (!refused && attempt) {
        attempt.mayExist = true;
      }
      // After a lost answer the order may exist, and lower stock would block its repeat. This also holds when
      // the repeat is refused: it can overtake the first request, which then takes the stock.
      if (refused && !attempt?.mayExist) {
        void refreshCartLimits(payload.items.map((item) => item.productId));
      }
      showError(msg);
    },
    onSettled: () => {
      submittingRef.current = false;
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
        return prev.map((item) =>
          item.productId === product.id ? stepQuantity({ ...item, active: true, maxStock: product.quantity }, 1) : item,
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
          active: true,
          typedQuantity: '1',
          unreadable: false,
        },
      ];
    });
  };

  const updateCartItem = (productId: number, change: (item: CartItem) => CartItem) => {
    setSubmitError(null);
    setCart((prev) => prev.map((item) => (item.productId === productId ? change(item) : item)));
  };

  const removeFromCart = (productId: number) => {
    setSubmitError(null);
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + (quantityError(item) ? 0 : item.unitPrice * Number(item.typedQuantity)), 0),
    [cart],
  );
  // Without every quantity there is no total, and nothing to compare the discount with.
  const quantitiesInvalid = cart.some((item) => quantityError(item) !== null);
  const amount = (value: number) => (quantitiesInvalid ? '—' : formatCurrency(value));
  const parsedDiscount = discountInput.trim() === '' ? 0 : Number(discountInput);
  // Checks the number, not its text: 1e-3 has too many decimals, 5.000 does not.
  const discountTooPrecise = Number(parsedDiscount.toFixed(2)) !== parsedDiscount;
  const discountInvalid =
    discountUnreadable ||
    discountTooPrecise ||
    Number.isNaN(parsedDiscount) ||
    parsedDiscount < 0 ||
    (!quantitiesInvalid && parsedDiscount > subtotal);
  const safeDiscount = discountInvalid ? 0 : parsedDiscount;
  const taxableAmount = Math.max(0, subtotal - safeDiscount);
  const estimatedTax = Math.round(taxableAmount * ESTIMATED_TAX_RATE * 100) / 100;
  const estimatedTotal = Math.round((taxableAmount + estimatedTax) * 100) / 100;

  const handleSubmitOrder = () => {
    if (submittingRef.current || cart.length === 0 || quantitiesInvalid || discountInvalid) {
      return;
    }
    setSubmitError(null);
    const payload: CreateOrderRequest = {
      customerId: customerId ? Number(customerId) : null,
      items: cart.map((item) => ({ productId: item.productId, quantity: Number(item.typedQuantity) })),
      discount: safeDiscount,
      notes: notes.trim() || undefined,
    };
    const payloadJson = JSON.stringify(payload);
    if (pendingAttemptRef.current?.payload !== payloadJson) {
      pendingAttemptRef.current = { key: newIdempotencyKey(), payload: payloadJson, mayExist: false };
    }
    submittingRef.current = true;
    submissionsRef.current += 1;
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
                      const inCart = cartByProductId.get(product.id);
                      const inCartQty = inCart && !quantityError(inCart) ? Number(inCart.typedQuantity) : 0;
                      const outOfStock = product.quantity <= 0;
                      const atLimit = Number(inCart?.typedQuantity ?? 0) >= product.quantity;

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
                label={`${cart.reduce((acc, item) => acc + (quantityError(item) ? 0 : Number(item.typedQuantity)), 0)} items`}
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
                {cart.map((item) => {
                  const error = quantityError(item);
                  const errorId = `quantity-error-${item.productId}`;
                  return (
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
                            disabled={!(Number(item.typedQuantity) > 1)}
                            onClick={() => updateCartItem(item.productId, (current) => stepQuantity(current, -1))}
                          >
                            <RemoveIcon fontSize="small" />
                          </IconButton>
                          <TextField
                            size="small"
                            type="number"
                            value={item.typedQuantity}
                            onChange={(e) => {
                              const typedQuantity = e.target.value;
                              updateCartItem(item.productId, (current) => ({ ...current, typedQuantity }));
                            }}
                            onInput={(e) => {
                              const unreadable = (e.target as HTMLInputElement).validity.badInput;
                              updateCartItem(item.productId, (current) => ({ ...current, unreadable }));
                            }}
                            error={error !== null}
                            inputProps={{
                              min: 1,
                              max: item.maxStock,
                              'aria-label': `Quantity for ${item.name}`,
                              'aria-describedby': error ? errorId : undefined,
                              style: { textAlign: 'center', width: 46 },
                            }}
                          />
                          <IconButton
                            size="small"
                            aria-label={`Increase quantity for ${item.name}`}
                            disabled={Number(item.typedQuantity) >= item.maxStock}
                            onClick={() => updateCartItem(item.productId, (current) => stepQuantity(current, 1))}
                          >
                            <AddIcon fontSize="small" />
                          </IconButton>
                        </Stack>
                        <Typography variant="body2" fontWeight={700} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                          {error ? '—' : formatCurrency(item.unitPrice * Number(item.typedQuantity))}
                        </Typography>
                      </Stack>
                      {error ? (
                        <FormHelperText id={errorId} error>
                          {error}
                        </FormHelperText>
                      ) : null}
                    </Box>
                  );
                })}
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
                      ? quantitiesInvalid
                        ? 'Discount must be 0 or more'
                        : `Discount must be between ${formatCurrency(0)} and ${formatCurrency(subtotal)}`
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
                  {amount(subtotal)}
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
                  {amount(estimatedTax)}
                </Typography>
              </Stack>
              <Divider sx={{ my: 0.5 }} />
              <Stack direction="row" justifyContent="space-between">
                <Typography variant="subtitle1" fontWeight={700}>
                  Estimated Total
                </Typography>
                <Typography variant="subtitle1" fontWeight={700} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {amount(estimatedTotal)}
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
              disabled={cart.length === 0 || quantitiesInvalid || discountInvalid || createOrderMutation.isPending}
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
