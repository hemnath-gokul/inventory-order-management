import { Box, Button, Typography } from '@mui/material';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Unable to load data',
  message = 'Check your connection or try refreshing this view.',
  onRetry,
}: ErrorStateProps) {
  return (
    <Box
      role="alert"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        py: 6,
        px: 3,
        gap: 1,
      }}
    >
      <ErrorOutlineIcon aria-hidden="true" color="error" sx={{ fontSize: 40 }} />
      <Typography component="p" variant="subtitle1" fontWeight={600}>
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 440 }}>
        {message}
      </Typography>
      {onRetry ? (
        <Button variant="outlined" size="small" onClick={onRetry} sx={{ mt: 1 }}>
          Try again
        </Button>
      ) : null}
    </Box>
  );
}
