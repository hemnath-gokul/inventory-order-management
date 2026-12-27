import { useEffect, type ReactNode } from 'react';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { LOOK_KEY, theme } from '../utils/theme';

/** Light or dark: first as on the device, then as chosen in the profile. Paper is always light. */
export function Look({ children }: { children: ReactNode }) {
  useEffect(() => {
    const page = document.documentElement;
    let onScreen: string | null = null;
    const toPaper = () => {
      onScreen ??= page.getAttribute('data-look');
      page.setAttribute('data-look', 'light');
    };
    const toScreen = () => {
      if (onScreen) page.setAttribute('data-look', onScreen);
      onScreen = null;
    };
    window.addEventListener('beforeprint', toPaper);
    window.addEventListener('afterprint', toScreen);
    return () => {
      window.removeEventListener('beforeprint', toPaper);
      window.removeEventListener('afterprint', toScreen);
    };
  }, []);

  return (
    <ThemeProvider theme={theme} defaultMode="system" modeStorageKey={LOOK_KEY} disableTransitionOnChange>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}
