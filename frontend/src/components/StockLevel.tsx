import { Box, type SxProps, type Theme } from '@mui/material';

interface StockLevelProps {
  quantity: number;
  /** The mark. Without a reorder level there is nothing to compare with, so no mark is drawn. */
  reorderLevel: number;
  /** For deliveries: the mark is at the end, and a full bar is good. */
  goal?: boolean;
  height?: number;
  sx?: SxProps<Theme>;
}

/**
 * The sign of StockLedger: the bar is what is there, the mark is where to reorder, always at one third.
 * Screen readers skip it, because the number and the state are always written next to it.
 */
export function StockLevel({ quantity, reorderLevel, goal = false, height = 8, sx }: StockLevelProps) {
  const full = goal ? reorderLevel : reorderLevel * 3;
  const share = quantity <= 0 ? 0 : full > 0 ? Math.min(1, quantity / full) : 1;
  const low = !goal && reorderLevel > 0 && quantity <= reorderLevel;
  const bar = goal ? (share === 1 ? 'tone.success.bar' : 'chart.bar') : low ? 'tone.warning.bar' : 'chart.bar';

  return (
    <Box
      aria-hidden="true"
      data-testid="stock-level"
      data-share={Math.round(share * 100)}
      data-low={low}
      sx={{ position: 'relative', height, minWidth: 72, bgcolor: 'chart.track', borderRadius: 0.5, ...sx }}
    >
      <Box sx={{ position: 'absolute', inset: 0, right: 'auto', width: `${share * 100}%`, bgcolor: bar, borderRadius: 0.5 }} />
      {reorderLevel > 0 ? (
        <Box
          sx={{ position: 'absolute', left: goal ? 'calc(100% - 2px)' : '33.333%', top: -4, bottom: -4, width: 2, bgcolor: 'chart.mark' }}
        />
      ) : null}
    </Box>
  );
}
