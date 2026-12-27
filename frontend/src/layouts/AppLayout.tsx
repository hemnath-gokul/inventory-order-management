import { useState } from 'react';
import {
  Alert,
  AppBar,
  Box,
  Chip,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Tooltip,
  Typography,
} from '@mui/material';
import AddShoppingCartOutlinedIcon from '@mui/icons-material/AddShoppingCartOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import CategoryOutlinedIcon from '@mui/icons-material/CategoryOutlined';
import ContactPageOutlinedIcon from '@mui/icons-material/ContactPageOutlined';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import MenuIcon from '@mui/icons-material/Menu';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import PointOfSaleOutlinedIcon from '@mui/icons-material/PointOfSaleOutlined';
import PlaylistAddCheckOutlinedIcon from '@mui/icons-material/PlaylistAddCheckOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import WarehouseOutlinedIcon from '@mui/icons-material/WarehouseOutlined';
import { Link as RouterLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import type { RoleName } from '../api/types';
import { NotificationsBell } from '../components/NotificationsBell';
import { PageFrame } from '../components/PageFrame';
import { ServerStatusNotice } from '../components/ServerStatusNotice';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel } from '../utils/formatters';

const DRAWER_WIDTH = 248;

interface NavItem {
  label: string;
  to: string;
  icon: JSX.Element;
  roles?: RoleName[];
  exact?: boolean;
}

const STAFF_ROLES: RoleName[] = ['ROLE_ADMIN', 'ROLE_EMPLOYEE'];

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: <DashboardOutlinedIcon fontSize="small" />, exact: true },
  {
    label: 'New Order',
    to: '/orders/new',
    icon: <PointOfSaleOutlinedIcon fontSize="small" />,
    exact: true,
    roles: STAFF_ROLES,
  },
  { label: 'Orders', to: '/orders', icon: <ReceiptLongOutlinedIcon fontSize="small" /> },
  { label: 'Inventory', to: '/inventory', icon: <WarehouseOutlinedIcon fontSize="small" /> },
  { label: 'Products', to: '/products', icon: <Inventory2OutlinedIcon fontSize="small" /> },
  { label: 'Categories', to: '/categories', icon: <CategoryOutlinedIcon fontSize="small" /> },
  {
    label: 'Purchase Orders',
    to: '/purchase-orders',
    icon: <AddShoppingCartOutlinedIcon fontSize="small" />,
  },
  {
    label: 'Reorder Suggestions',
    to: '/reorder-suggestions',
    icon: <PlaylistAddCheckOutlinedIcon fontSize="small" />,
  },
  { label: 'Suppliers', to: '/suppliers', icon: <LocalShippingOutlinedIcon fontSize="small" /> },
  { label: 'Customers', to: '/customers', icon: <ContactPageOutlinedIcon fontSize="small" /> },
  { label: 'Reports', to: '/reports', icon: <AssessmentOutlinedIcon fontSize="small" /> },
  {
    label: 'Users',
    to: '/users',
    icon: <PeopleOutlineIcon fontSize="small" />,
    roles: ['ROLE_ADMIN', 'ROLE_DEMO'],
  },
];

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout, hasRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const visibleNavItems = NAV_ITEMS.filter((item) => !item.roles || hasRole(item.roles));

  const isSelected = (item: NavItem) => {
    if (item.exact) {
      return location.pathname === item.to;
    }
    if (item.to === '/orders') {
      return location.pathname === '/orders' || (location.pathname.startsWith('/orders/') && location.pathname !== '/orders/new');
    }
    return location.pathname.startsWith(item.to);
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const drawerContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Toolbar sx={{ px: 2.5, gap: 1.5 }}>
        <Box
          sx={{
            width: 32,
            height: 32,
            borderRadius: 1.5,
            bgcolor: 'primary.main',
            color: 'common.white',
            display: 'grid',
            placeItems: 'center',
            fontWeight: 700,
            fontSize: '0.95rem',
          }}
        >
          SL
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" fontWeight={700} noWrap>
            StockLedger
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap display="block">
            Inventory Console
          </Typography>
        </Box>
      </Toolbar>
      <Divider />
      <List sx={{ px: 1.5, py: 2, flexGrow: 1 }}>
        {visibleNavItems.map((item) => {
          const selected = isSelected(item);
          return (
            <ListItemButton
              key={item.to}
              component={RouterLink}
              to={item.to}
              selected={selected}
              onClick={() => setMobileOpen(false)}
              sx={{
                borderRadius: 1.5,
                mb: 0.5,
                '&.Mui-selected': {
                  bgcolor: 'accent.wash',
                  color: 'primary.main',
                  '& .MuiListItemIcon-root': { color: 'primary.main' },
                },
              }}
            >
              <ListItemIcon sx={{ minWidth: 36, color: 'text.secondary' }}>{item.icon}</ListItemIcon>
              <ListItemText
                primary={item.label}
                primaryTypographyProps={{ fontSize: '0.9rem', fontWeight: selected ? 600 : 500 }}
              />
            </ListItemButton>
          );
        })}
      </List>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        className="no-print"
        sx={{
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          ml: { md: `${DRAWER_WIDTH}px` },
          bgcolor: 'background.paper',
          borderBottom: '1px solid',
          borderColor: 'divider',
          borderTop: 'none',
          borderLeft: 'none',
          borderRight: 'none',
        }}
      >
        <Toolbar sx={{ gap: 1.5 }}>
          <IconButton
            color="inherit"
            aria-label="Open navigation menu"
            edge="start"
            onClick={() => setMobileOpen(!mobileOpen)}
            sx={{ display: { md: 'none' } }}
          >
            <MenuIcon />
          </IconButton>

          <Box sx={{ flexGrow: 1 }} />

          <NotificationsBell />

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, pl: 1 }}>
            <Box sx={{ textAlign: 'right', display: { xs: 'none', sm: 'block' } }}>
              <Typography variant="body2" fontWeight={600} lineHeight={1.2}>
                {user?.fullName ?? 'User'}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {user?.email}
              </Typography>
            </Box>
            <Chip
              size="small"
              label={formatRoleLabel(user?.role)}
              color={user?.role === 'ROLE_ADMIN' ? 'primary' : user?.role === 'ROLE_DEMO' ? 'secondary' : 'default'}
              variant="outlined"
            />
          </Box>

          <Tooltip title="Sign out">
            <IconButton aria-label="Sign out" onClick={handleLogout} color="inherit">
              <LogoutOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Toolbar>
      </AppBar>

      <Box component="nav" className="no-print" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: 'block', md: 'none' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: DRAWER_WIDTH },
          }}
        >
          {drawerContent}
        </Drawer>
        <Drawer
          variant="permanent"
          open
          sx={{
            display: { xs: 'none', md: 'block' },
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: DRAWER_WIDTH,
              borderRight: '1px solid',
              borderTop: 'none',
              borderBottom: 'none',
              borderLeft: 'none',
            },
          }}
        >
          {drawerContent}
        </Drawer>
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0,
          p: { xs: 2, sm: 3 },
          mt: '64px',
        }}
      >
        {user?.role === 'ROLE_DEMO' ? (
          <Alert severity="info" className="no-print" sx={{ mb: 2 }}>
            You are viewing a read-only demo. Browse every screen freely; buttons that change data are hidden.
          </Alert>
        ) : null}
        <ServerStatusNotice />
        <PageFrame>
          <Outlet />
        </PageFrame>
      </Box>
    </Box>
  );
}
