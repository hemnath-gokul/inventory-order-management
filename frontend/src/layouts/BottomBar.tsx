import { Box, ButtonBase } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import MenuIcon from '@mui/icons-material/Menu';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { entryOf } from './navigation';

const ENTRIES = [
  { label: 'Home', to: '/', icon: DashboardOutlinedIcon },
  { label: 'Orders', to: '/orders', icon: ReceiptLongOutlinedIcon },
  { label: 'New order', to: '/orders/new', icon: AddIcon },
  { label: 'Stock', to: '/inventory', icon: Inventory2OutlinedIcon },
];

const button = { display: 'grid', justifyItems: 'center', gap: 0.25, py: 0.6, fontSize: '0.72rem', fontWeight: 550, borderRadius: 1 };

/** The menu of a phone: four places that are needed most, and the whole menu. */
export function BottomBar({ onMore, moreOpen }: { onMore: () => void; moreOpen: boolean }) {
  const chosen = entryOf(useLocation().pathname);
  const { hasRole } = useAuth();
  const entries = ENTRIES.filter(({ to }) => {
    const roles = entryOf(to)?.roles;
    return !roles || hasRole(roles);
  });
  return (
    <Box
      component="nav"
      aria-label="Main, phone"
      className="no-print"
      sx={{
        position: 'fixed',
        inset: 'auto 0 0',
        zIndex: 1100,
        display: 'grid',
        gridAutoFlow: 'column',
        gridAutoColumns: '1fr',
        px: 0.5,
        pt: 0.5,
        pb: 'calc(6px + env(safe-area-inset-bottom))',
        bgcolor: 'background.paper',
        borderTop: '1px solid',
        borderColor: 'divider',
        '@media (max-height: 460px)': { position: 'static' },
      }}
    >
      {entries.map(({ label, to, icon: Icon }) => {
        const isChosen = chosen !== undefined && chosen === entryOf(to);
        return (
          <ButtonBase
            key={to}
            component={Link}
            to={to}
            aria-current={isChosen ? 'page' : undefined}
            sx={{ ...button, color: isChosen ? 'accent.ink' : 'text.secondary' }}
          >
            <Box
              component="span"
              sx={to === '/orders/new' ? { display: 'flex', bgcolor: 'primary.main', color: 'primary.contrastText', borderRadius: 1.5, px: 1.75, py: 0.35 } : { display: 'flex' }}
            >
              <Icon aria-hidden="true" sx={{ fontSize: 21 }} />
            </Box>
            {label}
          </ButtonBase>
        );
      })}
      <ButtonBase aria-haspopup="dialog" aria-expanded={moreOpen} onClick={onMore} sx={{ ...button, color: 'text.secondary' }}>
        <MenuIcon aria-hidden="true" sx={{ fontSize: 21 }} />
        More
      </ButtonBase>
    </Box>
  );
}
