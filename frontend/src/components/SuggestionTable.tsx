import { Box, Checkbox, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';
import type { ReorderSuggestionResponse } from '../api/types';
import { formatCurrency, formatInteger } from '../utils/formatters';
import { HIDDEN } from '../utils/hidden';
import { NameCell } from './NameCell';
import { Soft } from './Soft';
import { StockLevel } from './StockLevel';

interface SuggestionTableProps {
  label: string;
  suggestions: ReorderSuggestionResponse[];
  withCost: boolean;
  /** What was taken out of the order. */
  left: ReadonlySet<number>;
  /** Without it, there is nothing to choose. */
  onToggle?: (productId: number) => void;
}

const WIDE = { display: { xs: 'none', md: 'table-cell' } } as const;
const WIDEST = { display: { xs: 'none', lg: 'table-cell' }, fontVariantNumeric: 'tabular-nums' } as const;

export function SuggestionTable({ label, suggestions, withCost, left, onToggle }: SuggestionTableProps) {
  return (
    <TableContainer>
      <Table aria-label={label}>
        <TableHead>
          <TableRow>
            {onToggle ? <TableCell padding="checkbox"><Box component="span" sx={HIDDEN}>Order it</Box></TableCell> : null}
            <TableCell>Product</TableCell>
            <TableCell sx={{ ...WIDE, width: '24%' }}>Level</TableCell>
            <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>Left / reorder at</TableCell>
            <TableCell align="right">Order</TableCell>
            {withCost ? <TableCell align="right" sx={WIDEST}>Unit cost</TableCell> : null}
            {withCost ? <TableCell align="right" sx={WIDEST}>Cost</TableCell> : null}
          </TableRow>
        </TableHead>
        <TableBody>
          {suggestions.map((one) => (
            <TableRow key={one.productId}>
              {onToggle ? (
                <TableCell padding="checkbox">
                  <Checkbox checked={!left.has(one.productId)} onChange={() => onToggle(one.productId)} slotProps={{ input: { 'aria-label': `Order ${one.name}` } }} />
                </TableCell>
              ) : null}
              <TableCell><NameCell name={one.name} note={one.sku} to={`/products?product=${one.productId}`} /></TableCell>
              <TableCell sx={WIDE}><StockLevel quantity={one.currentQuantity} reorderLevel={one.reorderLevel} /></TableCell>
              <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                {formatInteger(one.currentQuantity)} <Soft>/ {formatInteger(one.reorderLevel)}</Soft>
              </TableCell>
              <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}><Box component="strong">{formatInteger(one.suggestedOrderQuantity)}</Box></TableCell>
              {withCost ? <TableCell align="right" sx={WIDEST}><Soft>{one.costPrice === null ? 'Not known' : formatCurrency(one.costPrice)}</Soft></TableCell> : null}
              {withCost ? <TableCell align="right" sx={WIDEST}>{one.costPrice === null ? '' : formatCurrency(one.costPrice * one.suggestedOrderQuantity)}</TableCell> : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
