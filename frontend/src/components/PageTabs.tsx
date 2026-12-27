import { useEffect, useRef } from 'react';
import { Box, Link } from '@mui/material';
import { Link as RouterLink, useLocation } from 'react-router-dom';

interface PageTabsProps {
  label: string;
  tabs: readonly { label: string; to: string }[];
  /** The address of the open tab, when the path alone does not tell. */
  current?: string;
}

/** Pages that belong together. Each is a real link with its own address. */
export function PageTabs({ label, tabs, current: open }: PageTabsProps) {
  const { pathname } = useLocation();
  const address = open ?? pathname;
  const row = useRef<HTMLElement>(null);

  // On a phone the open tab may be outside the row.
  useEffect(() => {
    const tab = row.current?.querySelector<HTMLElement>('[aria-current]');
    if (row.current && tab) row.current.scrollLeft = tab.offsetLeft - (row.current.clientWidth - tab.offsetWidth) / 2;
  }, [address]);

  return (
    <Box
      component="nav"
      ref={row}
      aria-label={label}
      className="no-print"
      sx={{ position: 'relative', display: 'flex', gap: { xs: 2.25, md: 3 }, overflowX: 'auto', borderBottom: '1px solid', borderColor: 'divider', mb: 2 }}
    >
      {tabs.map((tab) => {
        const current = tab.to === address;
        return (
          <Link
            key={tab.to}
            component={RouterLink}
            to={tab.to}
            underline="none"
            aria-current={current ? 'page' : undefined}
            sx={{
              flex: 'none',
              px: '1px',
              pt: 1,
              pb: 1.125,
              fontWeight: 550,
              color: current ? 'text.primary' : 'text.secondary',
              boxShadow: current ? 'inset 0 -2px 0 var(--mui-palette-text-primary)' : 'none',
              '&:hover': { color: 'text.primary' },
              '&:focus-visible': { outlineOffset: -2 },
            }}
          >
            {tab.label}
          </Link>
        );
      })}
    </Box>
  );
}
