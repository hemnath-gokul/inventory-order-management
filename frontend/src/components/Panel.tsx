import { useId, type ReactNode } from 'react';
import { Box, Paper, Typography, type SxProps, type Theme } from '@mui/material';

interface PanelProps {
  title: ReactNode;
  /** To the right of the title: a link or a short note. */
  aside?: ReactNode;
  children: ReactNode;
  sx?: SxProps<Theme>;
}

/** A white card with a heading. */
export function Panel({ title, aside, children, sx }: PanelProps) {
  const id = useId();
  return (
    <Paper component="section" aria-labelledby={id} sx={{ display: 'flex', flexDirection: 'column', minWidth: 0, ...sx }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, px: 2, pt: 1.75, pb: 1, '& > a': { py: '2px' } }}>
        <Typography id={id} component="h2" variant="subtitle1" sx={{ mr: 'auto' }}>
          {title}
        </Typography>
        {aside}
      </Box>
      {children}
    </Paper>
  );
}
