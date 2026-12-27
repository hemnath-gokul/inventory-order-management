import { useId } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Avatar, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography, useColorScheme } from '@mui/material';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { authApi } from '../api/authApi';
import { useAuth } from '../hooks/useAuth';
import { extractErrorMessage } from '../utils/errorUtils';
import { initialsOf, roleName } from '../utils/person';
import { newPassword, PASSWORD_HINT } from '../utils/password';
import { Choice } from './Choice';
import { Facts } from './Facts';
import { FormDialog } from './FormDialog';
import { GuardedButton } from './GuardedButton';

interface ProfileDialogProps {
  onSignOut: () => void;
  onChangePassword: () => void;
  onClose: () => void;
}

export function ProfileDialog({ onSignOut, onChangePassword, onClose }: ProfileDialogProps) {
  const { user } = useAuth();
  const { mode, setMode } = useColorScheme();
  const titleId = useId();
  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth aria-labelledby={titleId}>
      <DialogTitle id={titleId}>Profile and password</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.75, minWidth: 0 }}>
          <Avatar aria-hidden="true" sx={{ width: 52, height: 52, fontSize: '1.2rem', fontWeight: 650, bgcolor: 'accent.wash', color: 'accent.ink' }}>
            {initialsOf(user?.fullName)}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: '1.0625rem', fontWeight: 650 }}>{user?.fullName}</Typography>
            <Typography color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{user?.email}</Typography>
          </Box>
        </Box>
        <Facts entries={[['Role', roleName(user?.role)], ['Orders you see', user?.role === 'ROLE_EMPLOYEE' ? 'The ones you created' : 'All orders']]} />
        <div>
          <Typography component="p" sx={{ fontSize: '0.8125rem', color: 'text.secondary', mb: 0.75 }}>Theme</Typography>
          <Choice label="Theme" value={mode ?? 'system'} options={[['system', 'As on this device'], ['light', 'Light'], ['dark', 'Dark']]} onChange={setMode} />
        </div>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onSignOut} sx={{ mr: 'auto' }}>Sign out</Button>
        <GuardedButton variant="contained" onClick={onChangePassword} reason="The demo account is shared, so its password cannot be changed.">
          Change password
        </GuardedButton>
      </DialogActions>
    </Dialog>
  );
}

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password'),
  newPassword,
});

/** The server ends every session of the account, so the person signs in again with the new password. */
export function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const form = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { currentPassword: '', newPassword: '' } });
  const { errors, isDirty } = form.formState;
  const save = useMutation({
    mutationFn: authApi.changePassword,
    onSuccess: () => {
      logout('Password changed. Sign in with the new one.');
      navigate('/login', { replace: true });
    },
  });
  return (
    <FormDialog
      title="Change your password"
      submitLabel="Change password"
      maxWidth="xs"
      pending={save.isPending}
      dirty={isDirty}
      error={save.error ? extractErrorMessage(save.error) : null}
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      onClose={onClose}
    >
      <TextField label="Current password" type="password" autoFocus autoComplete="current-password" error={Boolean(errors.currentPassword)} helperText={errors.currentPassword?.message} {...form.register('currentPassword')} />
      <TextField label="New password" type="password" autoComplete="new-password" error={Boolean(errors.newPassword)} helperText={errors.newPassword?.message ?? PASSWORD_HINT} {...form.register('newPassword')} />
      <Typography color="text.secondary">You then sign in again. An order that is not placed yet is lost.</Typography>
    </FormDialog>
  );
}
