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
        autoHideDuration={4500}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          onClose={handleClose}
          severity={toast.severity}
          variant="filled"
          aria-live="polite"
          sx={{ width: '100%', boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)' }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </ToastContext.Provider>
  );
}
