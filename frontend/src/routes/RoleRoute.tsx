import { Button, Paper, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { Link as RouterLink, Outlet } from 'react-router-dom';
import type { RoleName } from '../api/types';
import { PageTitle } from '../components/PageHeader';
import { useAuth } from '../hooks/useAuth';
import { roleName } from '../utils/person';

interface RoleRouteProps {
  allowedRoles: RoleName[];
}

export function RoleRoute({ allowedRoles }: RoleRouteProps) {
  const { user, hasRole } = useAuth();

  if (!hasRole(allowedRoles)) {
    return (
      <Paper sx={{ maxWidth: 620, mx: 'auto', mt: 4, px: 3, py: 5, textAlign: 'center' }}>
        <LockOutlinedIcon aria-hidden="true" sx={{ fontSize: 36, mb: 1, color: 'text.secondary' }} />
        <PageTitle title="You cannot open this page" />
        <Typography color="text.secondary" sx={{ mt: 0.75, mb: 2.5 }}>
          This page is for administrators. You are signed in as {user?.fullName}, {roleName(user?.role).toLowerCase()}. Ask an administrator if you need it.
        </Typography>
        <Button component={RouterLink} to="/" variant="contained">Go to the dashboard</Button>
      </Paper>
    );
  }

  return <Outlet />;
}
