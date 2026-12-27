import { Box, Link, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';

interface NameCellProps {
  name: string;
  /** A code or address below the name. */
  note?: string | null;
  onOpen?: () => void;
  to?: string;
}

const NAME = { fontWeight: 550, textAlign: 'left', verticalAlign: 'baseline', overflowWrap: 'anywhere', minHeight: 24 } as const;

/** The first column of a list. The name is a real button or link, so the details also open with the keyboard. */
export function NameCell({ name, note, onOpen, to }: NameCellProps) {
  return (
    <Box sx={{ minWidth: 0 }}>
      {to ? (
        <Link component={RouterLink} to={to} color="inherit" underline="hover" sx={NAME}>{name}</Link>
      ) : onOpen ? (
        <Link component="button" type="button" color="inherit" underline="hover" onClick={onOpen} sx={{ ...NAME, font: 'inherit', fontWeight: 550 }}>{name}</Link>
      ) : (
        <Box component="span" sx={NAME}>{name}</Box>
      )}
      {note ? (
        <Typography component="div" sx={{ fontSize: '0.8125rem', lineHeight: 1.35, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
          {note}
        </Typography>
      ) : null}
    </Box>
  );
}
