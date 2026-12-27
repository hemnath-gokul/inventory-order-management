import { useCallback, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Snackbar } from '@mui/material';
import type { AlertColor } from '@mui/material';
import { ToastContext, type ToastContextValue, type ToastState } from './toast-context';

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState>({
    open: false,
    message: '',
    severity: 'info',
  });

  const openToast = useCallback((message: string, severity: AlertColor) => {
    setToast({ open: true, message, severity });
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      showSuccess: (msg) => openToast(msg, 'success'),
      showError: (msg) => openToast(msg, 'error'),
      showInfo: (msg) => openToast(msg, 'info'),
    }),
    [openToast],
  );

  const handleClose = () => {
    setToast((prev) => ({ ...prev, open: false }));
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Snackbar
        open={toast.open}
        autoHideDuration={9000}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        sx={{ ml: { lg: '232px' }, mb: { xs: 8, md: 0 } }}
      >
        <Alert
          onClose={handleClose}
          severity={toast.severity}
          variant="standard"
          aria-live="polite"
          sx={{ width: '100%', boxShadow: 'shadow.menu' }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </ToastContext.Provider>
  );
}
