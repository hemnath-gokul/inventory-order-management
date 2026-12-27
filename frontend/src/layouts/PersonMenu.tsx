import { useState } from 'react';
import { Avatar, Box, ButtonBase, Divider, ListItemIcon, Menu, MenuItem, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { formatRoleLabel } from '../utils/formatters';

function initials(name = '') {
  const words = name.trim().split(/\s+/);
  return ((words[0]?.[0] ?? '') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase() || '?';
}

export function PersonMenu() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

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
          {initials(user?.fullName)}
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
          <Typography variant="subtitle2">{user?.fullName}</Typography>
          <Typography variant="caption" color="text.secondary" display="block">
            {user?.email}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {formatRoleLabel(user?.role)}
          </Typography>
        </Box>
        <Divider />
        <MenuItem
          onClick={() => {
            setAnchor(null);
            logout();
            navigate('/login', { replace: true });
          }}
        >
          <ListItemIcon>
            <LogoutOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Sign out
        </MenuItem>
      </Menu>
    </>
  );
}
