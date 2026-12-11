import { Box, CircularProgress, Grid2, Paper, Skeleton, Stack, Typography } from '@mui/material';

interface LoadingStateProps {
  message?: string;
  minHeight?: number;
  variant?: 'spinner' | 'table' | 'cards';
  rows?: number;
}

export function LoadingState({
  message = 'Loading…',
  minHeight = 220,
  variant = 'spinner',
  rows = 6,
}: LoadingStateProps) {
  if (variant === 'table') {
    return (
      <Box role="status" aria-live="polite" aria-label={message} sx={{ p: 2.5 }}>
        <Stack spacing={1.5}>
          <Skeleton variant="rounded" height={36} />
          {Array.from({ length: rows }).map((_, idx) => (
            <Skeleton key={idx} variant="rounded" height={42} />
          ))}
        </Stack>
      </Box>
    );
  }

  if (variant === 'cards') {
    return (
      <Box role="status" aria-live="polite" aria-label={message}>
        <Grid2 container spacing={2.5}>
          {Array.from({ length: rows }).map((_, idx) => (
            <Grid2 key={idx} size={{ xs: 12, sm: 6, lg: 3 }}>
              <Paper sx={{ p: 2.5 }}>
                <Skeleton variant="text" width="45%" height={20} />
                <Skeleton variant="text" width="65%" height={40} sx={{ mt: 0.5 }} />
                <Skeleton variant="text" width="55%" height={18} sx={{ mt: 0.5 }} />
              </Paper>
            </Grid2>
          ))}
        </Grid2>
      </Box>
    );
  }

  return (
    <Box
      role="status"
      aria-live="polite"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 1.5,
        minHeight,
        p: 3,
      }}
    >
      <CircularProgress size={30} />
      <Typography variant="body2" color="text.secondary">
        {message}
      </Typography>
    </Box>
  );
}
