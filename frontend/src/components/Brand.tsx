import { Box, Typography, type SxProps, type Theme } from '@mui/material';

interface BrandMarkProps {
  size?: number;
  sx?: SxProps<Theme>;
}

/** Three levels on a shelf and the mark where to reorder. The mark takes the color of the text around it. */
export function BrandMark({ size = 26, sx }: BrandMarkProps) {
  return (
    <Box component="svg" viewBox="0 0 24 24" aria-hidden="true" sx={{ width: size, height: size, flex: 'none', ...sx }}>
      <Box component="g" sx={{ fill: 'var(--level, #6FA8FF)' }}>
        <path d="M3 3.5h3.4v4.4H3a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1ZM10.8 3.5H21a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1H10.8Z" />
        <path d="M3 9.8h3.4v4.4H3a1 1 0 0 1-1-1v-2.4a1 1 0 0 1 1-1ZM10.8 9.8H13a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1h-2.2Z" />
        <path d="M3 16.1h3.4v4.4H3a1 1 0 0 1-1-1v-2.4a1 1 0 0 1 1-1ZM10.8 16.1H17a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1h-6.2Z" />
      </Box>
      <path d="M8.6 1v22" stroke="currentColor" strokeWidth="2" />
    </Box>
  );
}

export function Brand({ size = 26, nameHidden = false }: { size?: number; nameHidden?: boolean }) {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.25, color: 'inherit' }}>
      <BrandMark size={size} />
      <Typography
        component="span"
        sx={{
          fontWeight: 700,
          fontSize: size * 0.63,
          letterSpacing: '-0.02em',
          ...(nameHidden ? { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)' } : {}),
        }}
      >
        StockLedger
      </Typography>
    </Box>
  );
}
