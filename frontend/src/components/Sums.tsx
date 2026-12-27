import { Box } from '@mui/material';
import { formatCurrency } from '../utils/formatters';

interface SumsProps {
  subtotal: number;
  discount: number;
  tax: number;
  taxLabel?: string;
  total: number;
  /** Something is missing, so the amounts are not known yet. */
  unknown?: boolean;
}

/** From the subtotal to the total, below an order. */
export function Sums({ subtotal, discount, tax, taxLabel = 'Tax', total, unknown = false }: SumsProps) {
  const amount = (value: number) => (unknown ? '—' : formatCurrency(value));
  return (
    <Box
      component="dl"
      sx={{
        m: 0,
        display: 'grid',
        gap: 0.5,
        fontVariantNumeric: 'tabular-nums',
        '& > div': { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2 },
        '& dt': { color: 'text.secondary' },
        '& dd': { m: 0 },
        '& > div:last-of-type': { mt: 0.5, pt: 1, borderTop: '1px solid', borderColor: 'divider', fontSize: '1.3rem', fontWeight: 650, letterSpacing: '-0.02em' },
        '& > div:last-of-type dt': { color: 'text.primary' },
      }}
    >
      <div><dt>Subtotal</dt><dd>{amount(subtotal)}</dd></div>
      {discount > 0 ? <div><dt>Discount</dt><dd>−{formatCurrency(discount)}</dd></div> : null}
      <div><dt>{taxLabel}</dt><dd>{amount(tax)}</dd></div>
      <div><dt>Total</dt><dd>{amount(total)}</dd></div>
    </Box>
  );
}
