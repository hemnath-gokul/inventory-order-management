import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Button, Divider, Stack, TextField, Typography } from '@mui/material';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { authApi } from '../api/authApi';
import { Brand } from '../components/Brand';
import { ServerStatusNotice } from '../components/ServerStatusNotice';
import { StockLevel } from '../components/StockLevel';
import { useAuth } from '../hooks/useAuth';
import { extractErrorMessage } from '../utils/errorUtils';

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

/** Name, quantity, reorder level. Only an example, nothing of a real shop. */
const EXAMPLES: [string, number, number][] = [
  ['Whole Wheat Atta 10kg', 138, 25],
  ['Pure Ghee 1L', 22, 15],
  ['Sunflower Oil 5L', 3, 10],
  ['Wood Glue 200g', 6, 15],
  ['Handwash Refill 750ml', 0, 15],
];

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { isAuthenticated, isLoading, login, loginAsDemo, notice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  // Fetched while the person types, so that nobody waits for it after signing in.
  useEffect(() => {
    import('../layouts/AppLayout').catch(() => undefined);
  }, []);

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

  const busy = isSubmitting || demoLoading;

  return (
    <Box
      sx={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(420px, 0.96fr) 1.04fr' }, bgcolor: 'background.paper' }}
    >
      <Box component="main" sx={{ display: 'grid', alignContent: { xs: 'start', sm: 'center' }, justifyItems: 'center', px: 2.5, py: { xs: 4, sm: 5 } }}>
        <Box sx={{ width: '100%', maxWidth: 400 }}>
          <Box sx={{ '--level': 'var(--mui-palette-primary-main)', mb: 4 }}>
            <Brand size={31} />
          </Box>

          <Typography variant="h4" component="h1" sx={{ mb: 2.25 }}>
            Sign in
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

          {demoEnabled ? (
            <>
              <Button variant="contained" size="large" fullWidth startIcon={<VisibilityOutlinedIcon />} onClick={onTryDemo} disabled={busy}>
                {demoLoading ? 'Opening the demo…' : 'Try the demo'}
              </Button>
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1.25 }}>
                No sign-up. Look at every screen and open the reports. The demo cannot save or change anything.
              </Typography>
              <Divider sx={{ my: 2.5, color: 'text.secondary', fontSize: '0.8125rem' }}>or use your account</Divider>
            </>
          ) : null}

          <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
            <Stack spacing={2.25}>
              <TextField
                label="Email"
                type="email"
                fullWidth
                autoComplete="username"
                spellCheck={false}
                error={Boolean(errors.email)}
                helperText={errors.email?.message}
                {...register('email')}
              />
              <TextField
                label="Password"
                type="password"
                fullWidth
                autoComplete="current-password"
                error={Boolean(errors.password)}
                helperText={errors.password?.message}
                {...register('password')}
              />
              <Button type="submit" variant={demoEnabled ? 'outlined' : 'contained'} size="large" fullWidth disabled={busy || isLoading}>
                {isSubmitting ? 'Signing in…' : 'Sign in'}
              </Button>
            </Stack>
          </Box>
        </Box>
      </Box>

      <Box
        component="aside"
        sx={{ display: { xs: 'none', lg: 'grid' }, alignContent: 'center', bgcolor: 'band.bg', color: 'band.ink', px: 8.5, py: 5 }}
      >
        <Box sx={{ maxWidth: 580 }}>
          <Typography component="p" sx={{ fontSize: '2.375rem', fontWeight: 650, letterSpacing: '-0.03em', lineHeight: 1.14, textWrap: 'balance' }}>
            See what is running low before a customer does.
          </Typography>
          <Typography sx={{ color: 'band.soft', fontSize: '1rem', mt: 1.5, mb: 3.5 }}>
            StockLedger keeps the stock, orders and purchases of a shop in one place.
          </Typography>
          <Box
            component="ul"
            aria-label="Example of stock levels"
            sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2, '--mui-palette-chart-track': 'var(--mui-palette-side-on)', '--mui-palette-chart-mark': 'white', '--mui-palette-chart-bar': 'var(--mui-palette-side-mark)' }}
          >
            {EXAMPLES.map(([name, quantity, reorderLevel]) => (
              <Box component="li" key={name} sx={{ display: 'grid', gridTemplateColumns: '1fr 1.35fr 92px', gap: 2, alignItems: 'center' }}>
                <span>{name}</span>
                <StockLevel quantity={quantity} reorderLevel={reorderLevel} />
                <Box component="span" sx={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                  {quantity === 0 ? 'Out of stock' : `${quantity} left${quantity <= reorderLevel ? ', low' : ''}`}
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
