import { Box, Button, Paper, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { Link as RouterLink, Outlet } from 'react-router-dom';
import type { RoleName } from '../api/types';
import { useAuth } from '../hooks/useAuth';

interface RoleRouteProps {
  allowedRoles: RoleName[];
}

export function RoleRoute({ allowedRoles }: RoleRouteProps) {
  const { hasRole } = useAuth();

  if (!hasRole(allowedRoles)) {
    return (
      <Paper sx={{ p: 4, maxWidth: 480, mx: 'auto', mt: 4, textAlign: 'center' }}>
        <LockOutlinedIcon aria-hidden="true" color="error" sx={{ fontSize: 40, mb: 1 }} />
        <Typography variant="h6" gutterBottom>
          Access restricted
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
          You do not have permission to view this page. Contact an administrator if you need access.
        </Typography>
        <Box>
          <Button component={RouterLink} to="/" variant="contained">
            Return to Overview
          </Button>
        </Box>
      </Paper>
    );
  }

  return <Outlet />;
}
