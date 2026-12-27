import { useEffect, useState } from 'react';
import { Alert, AlertTitle, Box, Button, LinearProgress, Paper, Typography } from '@mui/material';
import { retryServer } from '../api/serverStatus';
import { useServerStatus } from '../hooks/useServerStatus';

function WakingNotice() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value + 1), 1_000);
    return () => clearInterval(timer);
  }, []);

  return (
    <Paper sx={{ mb: 2.5, p: 2, borderColor: 'primary.light' }}>
      <Box role="status">
        <Typography component="p" variant="subtitle2" fontWeight={700}>
          Waking up the demo server
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {seconds < 60
            ? 'This portfolio project sleeps when nobody is using it, so it can be hosted for free. It is usually ready in less than a minute.'
            : 'Still starting. This can take up to three minutes.'}
        </Typography>
      </Box>
      <LinearProgress aria-label="Waiting for the server" sx={{ mt: 1.5, borderRadius: 1 }} />
      <Typography variant="caption" color="text.secondary" aria-hidden="true" display="block" sx={{ mt: 0.75 }}>
        {seconds} s
      </Typography>
    </Paper>
  );
}

/** Tells the visitor that the server is waking up or cannot be reached. Shows nothing otherwise. */
export function ServerStatusNotice() {
  const status = useServerStatus();

  if (status === 'waking') {
    return <WakingNotice />;
  }
  if (status === 'unavailable') {
    return (
      <Alert
        severity="warning"
        sx={{ mb: 2.5 }}
        action={
          <Button color="inherit" size="small" sx={{ whiteSpace: 'nowrap' }} onClick={retryServer}>
            Try again
          </Button>
        }
      >
        <AlertTitle>The demo server is not answering</AlertTitle>
        It may be restarting, or its free hours for this month may be used up. Please try again in a few minutes.
      </Alert>
    );
  }
  return null;
}
