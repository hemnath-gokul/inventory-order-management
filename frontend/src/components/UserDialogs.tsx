import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { MenuItem, TextField, Typography } from '@mui/material';
import { Controller, useForm, type Control } from 'react-hook-form';
import { z } from 'zod';
import type { UserResponse } from '../api/types';
import { usersApi } from '../api/usersApi';
import { useRefresh } from '../hooks/useRefresh';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { newPassword, PASSWORD_HINT } from '../utils/password';
import { FormDialog } from './FormDialog';

const person = {
  fullName: z.string().trim().min(1, 'Enter a name').max(100, 'Max 100 characters'),
  role: z.enum(['ADMIN', 'EMPLOYEE']),
};
const editSchema = z.object(person);
const addSchema = z.object({
  ...person,
  email: z.string().trim().min(1, 'Enter an email address').email('This is not a complete email address').max(150, 'Max 150 characters'),
  password: newPassword,
});
const passwordSchema = z.object({ newPassword });

type AddValues = z.infer<typeof addSchema>;
type EditValues = z.infer<typeof editSchema>;

function RoleField({ control }: { control: Control<AddValues> | Control<EditValues> }) {
  return (
    <Controller
      name="role"
      control={control as Control<EditValues>}
      render={({ field }) => (
        <TextField select label="Role" {...field}>
          <MenuItem value="EMPLOYEE">Employee: takes orders and receives stock</MenuItem>
          <MenuItem value="ADMIN">Administrator: can change everything</MenuItem>
        </TextField>
      )}
    />
  );
}

export function AddUserDialog({ onClose }: { onClose: () => void }) {
  const refresh = useRefresh();
  const { showSuccess } = useToast();
  const form = useForm<AddValues>({
    resolver: zodResolver(addSchema),
    defaultValues: { fullName: '', email: '', password: '', role: 'EMPLOYEE' },
  });
  const { errors, isDirty } = form.formState;
  const save = useMutation({
    mutationFn: (values: AddValues) => usersApi.create(values),
    onSuccess: () => {
      refresh('users');
      showSuccess('User added');
      onClose();
    },
  });
  return (
    <FormDialog
      title="Add user"
      submitLabel="Add user"
      pending={save.isPending}
      dirty={isDirty}
      error={save.error ? extractErrorMessage(save.error) : null}
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      onClose={onClose}
    >
      <TextField label="Name" autoFocus autoComplete="off" error={Boolean(errors.fullName)} helperText={errors.fullName?.message} {...form.register('fullName')} />
      <TextField label="Email" type="email" autoComplete="off" error={Boolean(errors.email)} helperText={errors.email?.message} {...form.register('email')} />
      <RoleField control={form.control} />
      <TextField label="First password" type="password" autoComplete="new-password" error={Boolean(errors.password)} helperText={errors.password?.message ?? PASSWORD_HINT} {...form.register('password')} />
      <NoEmails />
    </FormDialog>
  );
}

export function EditUserDialog({ user, isSelf, onClose }: { user: UserResponse; isSelf: boolean; onClose: () => void }) {
  const refresh = useRefresh();
  const { showSuccess } = useToast();
  const form = useForm<EditValues>({
    resolver: zodResolver(editSchema),
    defaultValues: { fullName: user.fullName, role: user.role === 'ROLE_ADMIN' ? 'ADMIN' : 'EMPLOYEE' },
  });
  const { errors, isDirty } = form.formState;
  const save = useMutation({
    mutationFn: (values: EditValues) => usersApi.update(user.id, { ...values, enabled: user.enabled }),
    onSuccess: () => {
      refresh('users');
      showSuccess('User saved');
      onClose();
    },
  });
  return (
    <FormDialog
      title="Edit user"
      subtitle={user.email}
      submitLabel="Save user"
      pending={save.isPending}
      dirty={isDirty}
      error={save.error ? extractErrorMessage(save.error) : null}
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      onClose={onClose}
    >
      <TextField label="Name" autoFocus autoComplete="off" error={Boolean(errors.fullName)} helperText={errors.fullName?.message} {...form.register('fullName')} />
      {isSelf ? (
        <Typography color="text.secondary">You cannot change your own role, so that the shop always has an administrator.</Typography>
      ) : (
        <RoleField control={form.control} />
      )}
    </FormDialog>
  );
}

/** For somebody else. The own password needs the current one, see ChangePasswordDialog. */
export function SetPasswordDialog({ user, onClose }: { user: UserResponse; onClose: () => void }) {
  const { showSuccess } = useToast();
  const form = useForm({ resolver: zodResolver(passwordSchema), defaultValues: { newPassword: '' } });
  const { errors, isDirty } = form.formState;
  const save = useMutation({
    mutationFn: (password: string) => usersApi.resetPassword(user.id, password),
    onSuccess: () => {
      showSuccess('Password set');
      onClose();
    },
  });
  return (
    <FormDialog
      title="Set a new password"
      subtitle={user.fullName}
      submitLabel="Set password"
      maxWidth="xs"
      pending={save.isPending}
      dirty={isDirty}
      error={save.error ? extractErrorMessage(save.error) : null}
      onSubmit={form.handleSubmit((values) => save.mutate(values.newPassword))}
      onClose={onClose}
    >
      <TextField label="New password" type="password" autoFocus autoComplete="new-password" error={Boolean(errors.newPassword)} helperText={errors.newPassword?.message ?? PASSWORD_HINT} {...form.register('newPassword')} />
      <NoEmails />
    </FormDialog>
  );
}

function NoEmails() {
  return <Typography color="text.secondary">Tell the person yourself. StockLedger does not send emails.</Typography>;
}
