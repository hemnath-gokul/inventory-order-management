import { useEffect } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  documentTitle?: string;
  /** Tabs follow, so less room below. */
  dense?: boolean;
}

/** The heading of the page, also shown on the tab of the browser. */
export function PageTitle({ title, documentTitle }: { title: string; documentTitle?: string }) {
  useEffect(() => {
    document.title = `${documentTitle ?? title} · StockLedger`;
  }, [documentTitle, title]);

  return (
    <Typography variant="h5" component="h1" sx={{ textWrap: 'balance' }}>
      {title}
    </Typography>
  );
}

export function PageHeader({ title, subtitle, actions, documentTitle, dense }: PageHeaderProps) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      justifyContent="space-between"
      alignItems={{ xs: 'flex-start', sm: 'center' }}
      spacing={2}
      className="no-print"
      sx={{ mb: dense ? 1 : 2.25 }}
    >
      <Box sx={{ minWidth: 0 }}>
        <PageTitle title={title} documentTitle={documentTitle} />
        {subtitle ? (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, fontSize: '0.906rem' }}>
            {subtitle}
          </Typography>
        ) : null}
      </Box>
      {actions ? <Box sx={{ flexShrink: 0, display: 'flex', flexWrap: 'wrap', gap: 1 }}>{actions}</Box> : null}
    </Stack>
  );
}
