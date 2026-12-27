import { Box, ButtonBase, Tooltip } from '@mui/material';
import type { ProductResponse } from '../api/types';
import { formatCurrency, formatInteger, formatRupees } from '../utils/formatters';
import { StockLevel } from './StockLevel';

interface ProductTilesProps {
  products: ProductResponse[];
  /** How many of a product are in the basket. */
  inBasket: (productId: number) => number;
  onAdd: (product: ProductResponse) => void;
}

/** One touch puts one into the basket. The number at the corner says how many are in it. */
export function ProductTiles({ products, inBasket, onAdd }: ProductTilesProps) {
  return (
    <Box
      component="ul"
      aria-label="Products to choose from"
      sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(auto-fill, minmax(182px, 1fr))' } }}
    >
      {products.map((product) => {
        const chosen = inBasket(product.id);
        const left = Math.max(0, product.quantity - chosen);
        const isOut = product.quantity <= 0;
        const price = Number.isInteger(product.unitPrice) ? formatRupees(product.unitPrice) : formatCurrency(product.unitPrice);
        const reason = isOut ? `${product.name} is out of stock.` : left === 0 ? 'Everything that is left is in the basket.' : '';
        return (
          <Box component="li" key={product.id} sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' }}>
            <Tooltip title={reason} describeChild>
              <ButtonBase
                aria-label={[
                  isOut ? product.name : `Add ${product.name}`,
                  price,
                  isOut ? 'out of stock' : `${formatInteger(left)} left`,
                  chosen > 0 ? `${formatInteger(chosen)} in the basket` : '',
                ].filter(Boolean).join(', ')}
                aria-disabled={reason ? true : undefined}
                onClick={reason ? undefined : () => onAdd(product)}
                sx={{
                  position: 'relative',
                  font: 'inherit',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'stretch',
                  gap: 1,
                  textAlign: 'left',
                  px: 1.6,
                  py: 1.4,
                  borderRadius: 1,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: isOut ? 'surface.sunk' : 'background.paper',
                  color: isOut ? 'text.secondary' : 'text.primary',
                  ...(reason ? { cursor: 'not-allowed' } : { '&:hover': { borderColor: 'primary.main' } }),
                }}
              >
                {chosen > 0 ? (
                  <Box
                    component="span"
                    sx={{
                      position: 'absolute', top: -8, right: -7, minWidth: 25, height: 25, px: 0.75, borderRadius: 99, display: 'grid', placeItems: 'center',
                      bgcolor: 'primary.main', color: 'primary.contrastText', fontSize: '0.78rem', fontWeight: 650, outline: '2px solid', outlineColor: 'background.default',
                    }}
                  >
                    {formatInteger(chosen)}
                  </Box>
                ) : null}
                <Box component="span" sx={{ fontWeight: 550, lineHeight: 1.3, minHeight: '2.6em', overflowWrap: 'anywhere' }}>{product.name}</Box>
                <Box component="span" sx={{ fontSize: { xs: '1.3rem', md: '1.375rem' }, lineHeight: 1, fontWeight: 650, letterSpacing: '-0.025em', fontVariantNumeric: 'tabular-nums' }}>
                  {price}
                </Box>
                <StockLevel quantity={left} reorderLevel={product.reorderLevel} />
                <Box component="span" sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, fontSize: '0.8125rem', color: 'text.secondary', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                  <span>{isOut ? 'Out of stock' : `${formatInteger(left)} left`}</span>
                  <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{product.sku}</Box>
                </Box>
              </ButtonBase>
            </Tooltip>
          </Box>
        );
      })}
    </Box>
  );
}
