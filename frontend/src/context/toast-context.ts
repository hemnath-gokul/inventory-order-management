import { createContext } from 'react';
import type { AlertColor } from '@mui/material';

export interface ToastContextValue {
  showSuccess: (message: string) => void;
  showError: (message: string) => void;
  showInfo: (message: string) => void;
}

export const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export interface ToastState {
  open: boolean;
  message: string;
  severity: AlertColor;
}
