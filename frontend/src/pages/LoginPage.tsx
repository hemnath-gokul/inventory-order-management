import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Button, Divider, Paper, Stack, TextField, Typography } from '@mui/material';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { authApi } from '../api/authApi';
import { ServerStatusNotice } from '../components/ServerStatusNotice';
import { useAuth } from '../hooks/useAuth';
import { extractErrorMessage } from '../utils/errorUtils';

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { isAuthenticated, isLoading, login, loginAsDemo, notice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  useEffect(() => {
    document.title = 'Sign in · StockLedger';
  }, []);

  // Show the "Try demo" button only when the server has the read-only demo account switched on.
  useEffect(() => {
    let cancelled = false;
    authApi
      .demoStatus()
      .then((status) => {
        if (!cancelled) setDemoEnabled(status.enabled);
      })
      .catch(() => {
        if (!cancelled) setDemoEnabled(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  if (isAuthenticated) {
    return <Navigate to={from} replace />;
  }

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitError(null);
    try {
      await login(values);
      navigate(from, { replace: true });
    } catch (error) {
      setSubmitError(extractErrorMessage(error, 'Invalid email or password'));
    }
  };

  const onTryDemo = async () => {
    setSubmitError(null);
    setDemoLoading(true);
    try {
      await loginAsDemo();
      navigate('/', { replace: true });
    } catch (error) {
      setSubmitError(extractErrorMessage(error, 'The demo is not available right now. Please try again.'));
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        bgcolor: 'background.default',
        p: 2,
      }}
    >
      <Paper sx={{ width: '100%', maxWidth: 420, p: { xs: 3, sm: 4 } }}>
        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 3 }}>
          <Box
            sx={{
              width: 38,
              height: 38,
              borderRadius: 1.5,
              bgcolor: 'primary.main',
              color: 'common.white',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 700,
              fontSize: '1rem',
            }}
          >
            SL
          </Box>
          <Box>
            <Typography variant="h6" lineHeight={1.2}>
              StockLedger
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Inventory & Order Management
            </Typography>
          </Box>
        </Stack>

        <Typography variant="h5" component="h1" gutterBottom>
          Sign in
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Enter your credentials to access the inventory workspace.
        </Typography>

        <ServerStatusNotice />

        {notice && !submitError ? (
          <Alert severity="info" sx={{ mb: 2.5 }} role="status">
            {notice}
          </Alert>
        ) : null}

        {submitError ? (
          <Alert severity="error" sx={{ mb: 2.5 }} aria-live="polite">
            {submitError}
          </Alert>
        ) : null}

        <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <Stack spacing={2.25}>
            <TextField
              label="Email"
              type="email"
              fullWidth
              autoComplete="email"
              spellCheck={false}
              placeholder="admin@inventory.local…"
              error={Boolean(errors.email)}
              helperText={errors.email?.message}
              {...register('email')}
            />
            <TextField
              label="Password"
              type="password"
              fullWidth
              autoComplete="current-password"
              placeholder="Enter password…"
              error={Boolean(errors.password)}
              helperText={errors.password?.message}
              {...register('password')}
            />
            <Button
              type="submit"
              variant="contained"
              size="large"
              fullWidth
              disabled={isSubmitting || demoLoading || isLoading}
              sx={{ mt: 0.5 }}
            >
              {isSubmitting ? 'Signing in…' : 'Sign In'}
            </Button>
          </Stack>
        </Box>

        {demoEnabled ? (
          <>
            <Divider sx={{ my: 3 }}>or</Divider>
            <Button
              variant="outlined"
              size="large"
              fullWidth
              startIcon={<VisibilityOutlinedIcon />}
              onClick={onTryDemo}
              disabled={demoLoading || isSubmitting}
            >
              {demoLoading ? 'Opening demo…' : 'Try the demo'}
            </Button>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1, textAlign: 'center' }}>
              No sign-up needed. Explore every screen in read-only mode.
            </Typography>
          </>
        ) : null}
      </Paper>
    </Box>
  );
}
