import { useEffect } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  documentTitle?: string;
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

export function PageHeader({ title, subtitle, actions, documentTitle }: PageHeaderProps) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      justifyContent="space-between"
      alignItems={{ xs: 'flex-start', sm: 'center' }}
      spacing={2}
      className="no-print"
      sx={{ mb: 3 }}
    >
      <Box sx={{ minWidth: 0 }}>
        <PageTitle title={title} documentTitle={documentTitle} />
        {subtitle ? (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {subtitle}
          </Typography>
        ) : null}
      </Box>
      {actions ? <Box sx={{ flexShrink: 0 }}>{actions}</Box> : null}
    </Stack>
  );
}
