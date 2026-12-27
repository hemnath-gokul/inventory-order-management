import { Box } from '@mui/material';
import type { ReactNode } from 'react';
import { formatInteger } from '../utils/formatters';

/** A value that matters less than the others in the row. */
export function Soft({ children }: { children: ReactNode }) {
  return <Box component="span" sx={{ color: 'text.secondary' }}>{children}</Box>;
}

/** The number of the row, with its word on a phone, where no table head explains it. */
export function Count({ value, word }: { value: number; word: string }) {
  return (
    <>
      <Box component="strong" sx={{ fontWeight: 650 }}>{formatInteger(value)}</Box>
      <Box component="span" sx={{ display: { xs: 'inline', md: 'none' } }}> {word}</Box>
    </>
  );
}
