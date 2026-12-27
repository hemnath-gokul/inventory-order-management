import { lazy, Suspense, useState } from 'react';
import { Avatar, Box, ButtonBase, Divider, ListItemIcon, Menu, MenuItem, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import KeyOutlinedIcon from '@mui/icons-material/KeyOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { initialsOf, roleName } from '../utils/person';

// Loaded when they are opened, so that the first page stays small.
const ProfileDialog = lazy(() => import('../components/ProfileDialogs').then((m) => ({ default: m.ProfileDialog })));
const ChangePasswordDialog = lazy(() => import('../components/ProfileDialogs').then((m) => ({ default: m.ChangePasswordDialog })));

export function PersonMenu() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState<'profile' | 'password' | null>(null);
  const close = () => setOpen(null);
  const signOut = () => {
    setAnchor(null);
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <>
      <ButtonBase
        aria-label={`Your account: ${user?.fullName ?? 'User'}`}
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={{ display: 'flex', gap: 0.5, p: '3px 6px 3px 3px', minHeight: 40, borderRadius: 99, color: 'inherit' }}
      >
        <Avatar sx={{ width: 30, height: 30, fontSize: '0.78rem', fontWeight: 650, bgcolor: 'accent.wash', color: 'accent.ink' }}>
          {initialsOf(user?.fullName)}
        </Avatar>
        <ExpandMoreIcon aria-hidden="true" sx={{ fontSize: 18, display: { xs: 'none', md: 'block' } }} />
      </ButtonBase>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { minWidth: 240 } } }}
      >
        <Box role="presentation" sx={{ px: 2, py: 1 }}>
          <Typography component="p" variant="subtitle2">{user?.fullName}</Typography>
          <Typography variant="caption" color="text.secondary" display="block">
            {user?.email}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {roleName(user?.role)}
          </Typography>
        </Box>
        <Divider />
        <MenuItem
          onClick={() => {
            setAnchor(null);
            setOpen('profile');
          }}
        >
          <ListItemIcon>
            <KeyOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Profile and password
        </MenuItem>
        <MenuItem onClick={signOut}>
          <ListItemIcon>
            <LogoutOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Sign out
        </MenuItem>
      </Menu>
      <Suspense fallback={null}>
        {open === 'profile' ? <ProfileDialog onSignOut={signOut} onChangePassword={() => setOpen('password')} onClose={close} /> : null}
        {open === 'password' ? <ChangePasswordDialog onClose={close} /> : null}
      </Suspense>
    </>
  );
}
