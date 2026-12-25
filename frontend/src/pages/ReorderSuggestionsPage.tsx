import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import AddShoppingCartOutlinedIcon from '@mui/icons-material/AddShoppingCartOutlined';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { suppliersApi } from '../api/suppliersApi';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { PageHeader } from '../components/PageHeader';
import { usePermissions } from '../hooks/usePermissions';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatCurrency } from '../utils/formatters';
import { MONO_FONT_FAMILY } from '../utils/theme';
import type { NewPurchaseOrderPrefill } from './NewPurchaseOrderPage';

export function ReorderSuggestionsPage() {
  const { isAdmin, canViewAdminData } = usePermissions();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const supplierId = searchParams.get('supplierId') ?? '';
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const suppliersQuery = useQuery({
    queryKey: ['suppliers', 'lookup', 'active'],
    queryFn: () => suppliersApi.list({ page: 0, size: 100, sort: 'name,asc', active: true }),
  });

  const suggestionsQuery = useQuery({
    queryKey: ['reorder-suggestions', supplierId],
    queryFn: () => suppliersApi.getReorderSuggestions(Number(supplierId)),
    enabled: Boolean(supplierId),
  });

  const suggestions = suggestionsQuery.data ?? [];

  useEffect(() => {
    setSelected(new Set((suggestionsQuery.data ?? []).map((s) => s.productId)));
  }, [suggestionsQuery.data]);

  const allSelected = suggestions.length > 0 && selected.size === suggestions.length;
  const someSelected = selected.size > 0 && !allSelected;

  const toggle = (productId: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }
      return next;
    });
  };

  const selectedSuggestions = suggestions.filter((s) => selected.has(s.productId));
  const estimatedCost = selectedSuggestions.reduce(
    (sum, s) => sum + (s.costPrice ?? 0) * s.suggestedOrderQuantity,
    0,
  );

  const handleCreatePurchaseOrder = () => {
    const prefill: NewPurchaseOrderPrefill = {
      supplierId: Number(supplierId),
      items: selectedSuggestions.map((s) => ({
        productId: s.productId,
        sku: s.sku,
        name: s.name,
        quantityOrdered: s.suggestedOrderQuantity,
        unitCost: s.costPrice,
      })),
    };
    navigate('/purchase-orders/new', { state: { prefill } });
  };

  const renderBody = () => {
    if (!supplierId) {
      return (
        <EmptyState
          title="Choose a supplier"
          description="Pick a supplier to see its active products that are at or below their reorder level."
        />
      );
    }
    if (suggestionsQuery.isLoading) {
      return <LoadingState variant="table" rows={4} />;
    }
    if (suggestionsQuery.error) {
      return (
        <ErrorState message={extractErrorMessage(suggestionsQuery.error)} onRetry={() => suggestionsQuery.refetch()} />
      );
    }
    if (suggestions.length === 0) {
      return (
        <EmptyState
          title="Nothing to reorder"
          description="All of this supplier's active products are above their reorder level."
        />
      );
    }
    return (
      <TableContainer>
        <Table aria-label="Reorder suggestions">
          <TableHead>
            <TableRow>
              {isAdmin ? (
                <TableCell padding="checkbox">
                  <Checkbox
                    checked={allSelected}
                    indeterminate={someSelected}
                    onChange={() =>
                      setSelected(allSelected ? new Set() : new Set(suggestions.map((s) => s.productId)))
                    }
                    inputProps={{ 'aria-label': 'Select all suggestions' }}
                  />
                </TableCell>
              ) : null}
              <TableCell>SKU</TableCell>
              <TableCell>Product</TableCell>
              <TableCell>Category</TableCell>
              <TableCell align="right">On Hand</TableCell>
              <TableCell align="right">Reorder Level</TableCell>
              <TableCell align="right">Suggested Qty</TableCell>
              {canViewAdminData ? <TableCell align="right">Unit Cost</TableCell> : null}
              {canViewAdminData ? <TableCell align="right">Est. Cost</TableCell> : null}
            </TableRow>
          </TableHead>
          <TableBody>
            {suggestions.map((s) => (
              <TableRow key={s.productId} hover>
                {isAdmin ? (
                  <TableCell padding="checkbox">
                    <Checkbox
                      checked={selected.has(s.productId)}
                      onChange={() => toggle(s.productId)}
                      inputProps={{ 'aria-label': `Select ${s.name}` }}
                    />
                  </TableCell>
                ) : null}
                <TableCell sx={{ fontFamily: MONO_FONT_FAMILY }}>{s.sku}</TableCell>
                <TableCell>{s.name}</TableCell>
                <TableCell>{s.categoryName}</TableCell>
                <TableCell
                  align="right"
                  sx={{
                    fontVariantNumeric: 'tabular-nums',
                    color: s.currentQuantity === 0 ? 'error.main' : 'warning.main',
                    fontWeight: 600,
                  }}
                >
                  {s.currentQuantity}
                </TableCell>
                <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {s.reorderLevel}
                </TableCell>
                <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                  {s.suggestedOrderQuantity}
                </TableCell>
                {canViewAdminData ? (
                  <>
                    <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                      {formatCurrency(s.costPrice)}
                    </TableCell>
                    <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                      {s.costPrice !== null ? formatCurrency(s.costPrice * s.suggestedOrderQuantity) : '—'}
                    </TableCell>
                  </>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    );
  };

  return (
    <Box>
      <PageHeader
        title="Reorder Suggestions"
        subtitle="Low-stock products by supplier, with suggested quantities to bring them back above reorder level."
      />

      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={2}
          alignItems={{ md: 'center' }}
          justifyContent="space-between"
        >
          <TextField
            select
            size="small"
            label="Supplier"
            value={suppliersQuery.data ? supplierId : ''}
            onChange={(e) => setSearchParams(e.target.value ? { supplierId: e.target.value } : {})}
            sx={{ minWidth: { xs: '100%', md: 260 } }}
            disabled={suppliersQuery.isLoading}
          >
            {(suppliersQuery.data?.content ?? []).map((s) => (
              <MenuItem key={s.id} value={String(s.id)}>
                {s.name}
              </MenuItem>
            ))}
          </TextField>
          {isAdmin && suggestions.length > 0 ? (
            <Stack direction="row" spacing={2} alignItems="center">
              <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                {selected.size} selected · est. {formatCurrency(estimatedCost)}
              </Typography>
              <Button
                variant="contained"
                startIcon={<AddShoppingCartOutlinedIcon />}
                disabled={selected.size === 0}
                onClick={handleCreatePurchaseOrder}
              >
                Create Purchase Order
              </Button>
            </Stack>
          ) : null}
        </Stack>
      </Paper>

      {suppliersQuery.error ? (
        <Alert severity="error" sx={{ mb: 2 }}>
          {extractErrorMessage(suppliersQuery.error)}
        </Alert>
      ) : null}

      <Paper sx={{ overflow: 'hidden' }}>{renderBody()}</Paper>
    </Box>
  );
}
