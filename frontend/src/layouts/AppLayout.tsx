import { useState } from 'react';
import { Box, Drawer, Link as MuiLink } from '@mui/material';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Brand } from '../components/Brand';
import { GlobalSearch } from '../components/GlobalSearch';
import { NotificationsBell } from '../components/NotificationsBell';
import { PageFrame } from '../components/PageFrame';
import { ServerStatusNotice } from '../components/ServerStatusNotice';
import { useAuth } from '../hooks/useAuth';
import { useWindowSize } from '../hooks/useWindowSize';
import { BottomBar } from './BottomBar';
import { currentView, entryOf } from './navigation';
import { PersonMenu } from './PersonMenu';
import { SideMenu } from './SideMenu';

const WIDE = 232;
const NARROW = 64;
const MENU_KEY = 'stockledger_menu';

function savedNarrow() {
  try {
    return localStorage.getItem(MENU_KEY) === 'narrow';
  } catch {
    return false;
  }
}

export function AppLayout() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { isPhone, isNarrow } = useWindowSize();
  const [wantsNarrow, setWantsNarrow] = useState(savedNarrow);
  const [moreOpen, setMoreOpen] = useState(false);
  const narrow = isNarrow || wantsNarrow;

  const toggle = () => {
    setWantsNarrow(!wantsNarrow);
    try {
      localStorage.setItem(MENU_KEY, wantsNarrow ? 'wide' : 'narrow');
    } catch {
      // The choice then lasts until the page is closed.
    }
  };

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <MuiLink
        href="#main"
        className="no-print"
        sx={{ position: 'fixed', left: 12, top: -80, zIndex: 1500, bgcolor: 'background.paper', px: 1.75, py: 1.25, borderRadius: 1, '&:focus': { top: 12 } }}
      >
        Skip to content
      </MuiLink>

      {isPhone ? null : (
        <Box className="no-print" sx={{ width: narrow ? NARROW : WIDE, flex: 'none', bgcolor: 'side.bg' }}>
          <Box sx={{ position: 'sticky', top: 0, height: '100vh' }}>
            <SideMenu narrow={narrow} onToggle={isNarrow ? undefined : toggle} />
          </Box>
        </Box>
      )}

      <Box sx={{ flex: 1, minWidth: 0, pb: isPhone ? '72px' : 0, '@media (max-height: 460px)': { pb: 0 }, '@media print': { pb: 0 } }}>
        <Box
          component="header"
          className="no-print"
          sx={{
            position: 'sticky',
            top: 0,
            zIndex: 1100,
            display: 'flex',
            alignItems: 'center',
            gap: { xs: 0.25, md: 1 },
            height: 57,
            px: { xs: 1.5, md: 3.25 },
            bgcolor: { xs: 'band.bg', md: 'background.paper' },
            '--ring': { xs: 'var(--mui-palette-side-mark)', md: 'var(--mui-palette-focus)' },
            color: { xs: 'band.ink', md: 'text.primary' },
            borderBottom: '1px solid',
            borderColor: { xs: 'band.bg', md: 'divider' },
            '@media (max-height: 460px)': { position: 'static' },
          }}
        >
          {isPhone ? (
            <Box component={Link} to="/" sx={{ color: 'inherit', textDecoration: 'none' }}>
              <Brand size={24} />
            </Box>
          ) : (
            <Breadcrumbs pathname={pathname} />
          )}
          <Box sx={{ ml: 'auto' }} />
          <GlobalSearch />
          <NotificationsBell />
          <PersonMenu />
        </Box>

        {user?.role === 'ROLE_DEMO' ? (
          <Box
            className="no-print"
            sx={{ px: { xs: 1.75, md: 3.25 }, py: 0.9, bgcolor: 'accent.wash', borderBottom: '1px solid', borderColor: 'divider', fontSize: '0.875rem' }}
          >
            <strong>Read-only demo.</strong> Open every page and report. Nothing you do here is saved.
          </Box>
        ) : null}

        <Box
          component="main"
          id="main"
          tabIndex={-1}
          sx={{ px: { xs: 1.75, md: 3.25 }, pt: { xs: 2, md: 2.75 }, pb: { xs: 3.75, md: 7 }, maxWidth: 1440, outline: 'none' }}
        >
          <ServerStatusNotice />
          <PageFrame key={pathname.split('/')[1]}>
            <Outlet />
          </PageFrame>
        </Box>
      </Box>

      {isPhone ? (
        <>
          <BottomBar onMore={() => setMoreOpen(true)} moreOpen={moreOpen} />
          <Drawer
            open={moreOpen}
            onClose={() => setMoreOpen(false)}
            slotProps={{ paper: { role: 'dialog', 'aria-modal': true, 'aria-label': 'Menu', sx: { width: 'min(320px, 86vw)', border: 0, borderRadius: 0 } } }}
          >
            <SideMenu onNavigate={() => setMoreOpen(false)} />
          </Drawer>
        </>
      ) : null}
    </Box>
  );
}

function Breadcrumbs({ pathname }: { pathname: string }) {
  const entry = entryOf(pathname);
  if (!entry) return null;
  const view = currentView(pathname);
  const steps = [entry.group, entry.label, view].filter(Boolean);
  return (
    <Box
      component="nav"
      aria-label="You are here"
      sx={{ minWidth: 0, '& ol': { display: 'flex', gap: 0.9, m: 0, p: 0, listStyle: 'none', color: 'text.secondary', whiteSpace: 'nowrap' }, '& li + li::before': { content: '"/"', mr: 0.9, color: 'surface.control' } }}
    >
      <ol>
        {steps.map((step, index) => (
          <li key={step}>
            {index === steps.length - 1 ? (
              <Box component="span" aria-current="page" sx={{ color: 'text.primary', fontWeight: 550 }}>{step}</Box>
            ) : step === entry.label ? (
              <Box component={Link} to={entry.to} sx={{ color: 'inherit', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>{step}</Box>
            ) : (
              step
            )}
          </li>
        ))}
      </ol>
    </Box>
  );
}
