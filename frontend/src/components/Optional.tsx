import { Box } from '@mui/material';

/** The label of a field that may stay empty. */
export function Optional({ children }: { children: string }) {
  return (
    <>
      {children} <Box component="span" sx={{ fontWeight: 400, color: 'text.secondary' }}>(optional)</Box>
    </>
  );
}
