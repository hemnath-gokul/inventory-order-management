import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Tooltip,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import LockResetOutlinedIcon from '@mui/icons-material/LockResetOutlined';
import ToggleOffOutlinedIcon from '@mui/icons-material/ToggleOffOutlined';
import ToggleOnOutlinedIcon from '@mui/icons-material/ToggleOnOutlined';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import type { UserResponse } from '../api/types';
import { usersApi } from '../api/usersApi';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../components/DataTable';
import { PageHeader } from '../components/PageHeader';
import { useDebounce } from '../hooks/useDebounce';
import { usePermissions } from '../hooks/usePermissions';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { formatDateTime, formatRoleLabel } from '../utils/formatters';

const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

const createUserSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required').max(100, 'Max 100 characters'),
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email').max(150, 'Max 150 characters'),
  password: z
    .string()
    .regex(PASSWORD_REGEX, 'At least 8 characters with 1 letter and 1 digit'),
  role: z.enum(['ADMIN', 'EMPLOYEE']),
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required').max(100, 'Max 100 characters'),
  role: z.enum(['ADMIN', 'EMPLOYEE']),
  enabled: z.boolean(),
});

const resetPasswordSchema = z.object({
  newPassword: z
    .string()
    .regex(PASSWORD_REGEX, 'At least 8 characters with 1 letter and 1 digit'),
});

type CreateUserForm = z.infer<typeof createUserSchema>;
type UpdateUserForm = z.infer<typeof updateUserSchema>;
type ResetPasswordForm = z.infer<typeof resetPasswordSchema>;

export function UsersPage() {
  const queryClient = useQueryClient();
  const { isReadOnly } = usePermissions();
  const { showSuccess, showError } = useToast();

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [sortField, setSortField] = useState('id');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, 350);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserResponse | null>(null);
  const [resettingUser, setResettingUser] = useState<UserResponse | null>(null);
  const [togglingUser, setTogglingUser] = useState<UserResponse | null>(null);

  const queryKey = ['users', page, rowsPerPage, sortField, sortDirection, debouncedSearch];

  const { data, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: () =>
      usersApi.list({
        page,
        size: rowsPerPage,
        sort: `${sortField},${sortDirection}`,
        search: debouncedSearch || undefined,
      }),
  });

  const createForm = useForm<CreateUserForm>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { fullName: '', email: '', password: '', role: 'EMPLOYEE' },
  });

  const editForm = useForm<UpdateUserForm>({
    resolver: zodResolver(updateUserSchema),
    defaultValues: { fullName: '', role: 'EMPLOYEE', enabled: true },
  });

  const resetForm = useForm<ResetPasswordForm>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '' },
  });

  const createMutation = useMutation({
    mutationFn: usersApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      showSuccess('User created');
      setCreateOpen(false);
      createForm.reset();
    },
    onError: (err) => showError(extractErrorMessage(err)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateUserForm }) =>
      usersApi.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      showSuccess('User updated');
      setEditingUser(null);
    },
    onError: (err) => showError(extractErrorMessage(err)),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) =>
      usersApi.updateStatus(id, enabled),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      showSuccess(vars.enabled ? 'User enabled' : 'User disabled');
      setTogglingUser(null);
    },
    onError: (err) => showError(extractErrorMessage(err)),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: ({ id, newPassword }: { id: number; newPassword: string }) =>
      usersApi.resetPassword(id, newPassword),
    onSuccess: () => {
      showSuccess('Password reset');
      setResettingUser(null);
      resetForm.reset();
    },
    onError: (err) => showError(extractErrorMessage(err)),
  });

  const handleOpenEdit = (user: UserResponse) => {
    setEditingUser(user);
    editForm.reset({
      fullName: user.fullName,
      role: user.role === 'ROLE_ADMIN' ? 'ADMIN' : 'EMPLOYEE',
      enabled: user.enabled,
    });
  };

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
    setPage(0);
  };

  const columns: DataTableColumn<UserResponse>[] = [
    { id: 'fullName', label: 'Full Name', sortField: 'fullName', render: (u) => u.fullName },
    { id: 'email', label: 'Email', sortField: 'email', render: (u) => u.email },
    {
      id: 'role',
      label: 'Role',
      render: (u) => (
        <Chip
          size="small"
          label={formatRoleLabel(u.role)}
          color={u.role === 'ROLE_ADMIN' ? 'primary' : 'default'}
          variant="outlined"
        />
      ),
    },
    {
      id: 'enabled',
      label: 'Status',
      sortField: 'enabled',
      render: (u) => (
        <Chip
          size="small"
          label={u.enabled ? 'Active' : 'Disabled'}
          color={u.enabled ? 'success' : 'default'}
          variant="outlined"
        />
      ),
    },
    {
      id: 'createdAt',
      label: 'Created',
      sortField: 'createdAt',
      render: (u) => formatDateTime(u.createdAt),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (u) => (
        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
          <Tooltip title="Edit user">
            <IconButton size="small" aria-label={`Edit ${u.fullName}`} onClick={() => handleOpenEdit(u)}>
              <EditOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Reset password">
            <IconButton
              size="small"
              aria-label={`Reset password for ${u.fullName}`}
              onClick={() => {
                setResettingUser(u);
                resetForm.reset({ newPassword: '' });
              }}
            >
              <LockResetOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title={u.enabled ? 'Disable user' : 'Enable user'}>
            <IconButton
              size="small"
              aria-label={`${u.enabled ? 'Disable' : 'Enable'} ${u.fullName}`}
              color={u.enabled ? 'warning' : 'success'}
              onClick={() => setTogglingUser(u)}
            >
              {u.enabled ? (
                <ToggleOffOutlinedIcon fontSize="small" />
              ) : (
                <ToggleOnOutlinedIcon fontSize="small" />
              )}
            </IconButton>
          </Tooltip>
        </Stack>
      ),
    },
  ];

  return (
    <Box>
      <PageHeader
        title="Users"
        subtitle="Manage system administrators and warehouse employees."
        actions={
          isReadOnly ? undefined : (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => {
                createForm.reset({ fullName: '', email: '', password: '', role: 'EMPLOYEE' });
                setCreateOpen(true);
              }}
            >
              Create User
            </Button>
          )
        }
      />

      <Paper sx={{ p: 2, mb: 2 }}>
        <TextField
          size="small"
          label="Search users"
          placeholder="Search by name or email…"
          value={searchInput}
          onChange={(e) => {
            setSearchInput(e.target.value);
            setPage(0);
          }}
          sx={{ width: { xs: '100%', sm: 340 } }}
        />
      </Paper>

      <DataTable
        columns={isReadOnly ? columns.filter((column) => column.id !== 'actions') : columns}
        rows={data?.content ?? []}
        rowKey={(u) => u.id}
        totalElements={data?.totalElements ?? 0}
        page={page}
        rowsPerPage={rowsPerPage}
        sortField={sortField}
        sortDirection={sortDirection}
        loading={isLoading}
        error={error ? extractErrorMessage(error) : null}
        onRetry={() => refetch()}
        onPageChange={setPage}
        onRowsPerPageChange={(size) => {
          setRowsPerPage(size);
          setPage(0);
        }}
        onSortChange={handleSort}
      />

      {/* Create User Dialog */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create User</DialogTitle>
        <Box component="form" onSubmit={createForm.handleSubmit((v) => createMutation.mutate(v))} noValidate>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 0.5 }}>
              <TextField
                label="Full Name"
                fullWidth
                autoComplete="off"
                error={Boolean(createForm.formState.errors.fullName)}
                helperText={createForm.formState.errors.fullName?.message}
                {...createForm.register('fullName')}
              />
              <TextField
                label="Email"
                type="email"
                fullWidth
                autoComplete="off"
                spellCheck={false}
                error={Boolean(createForm.formState.errors.email)}
                helperText={createForm.formState.errors.email?.message}
                {...createForm.register('email')}
              />
              <TextField
                label="Password"
                type="password"
                fullWidth
                autoComplete="new-password"
                error={Boolean(createForm.formState.errors.password)}
                helperText={
                  createForm.formState.errors.password?.message ??
                  'Minimum 8 characters with at least 1 letter and 1 digit'
                }
                {...createForm.register('password')}
              />
              <Controller
                name="role"
                control={createForm.control}
                render={({ field }) => (
                  <TextField select label="Role" fullWidth {...field}>
                    <MenuItem value="EMPLOYEE">Employee</MenuItem>
                    <MenuItem value="ADMIN">Admin</MenuItem>
                  </TextField>
                )}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setCreateOpen(false)} color="inherit">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Creating…' : 'Create User'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog open={Boolean(editingUser)} onClose={() => setEditingUser(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Edit User</DialogTitle>
        <Box
          component="form"
          onSubmit={editForm.handleSubmit(
            (v) => editingUser && updateMutation.mutate({ id: editingUser.id, payload: v }),
          )}
          noValidate
        >
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 0.5 }}>
              <TextField
                label="Full Name"
                fullWidth
                error={Boolean(editForm.formState.errors.fullName)}
                helperText={editForm.formState.errors.fullName?.message}
                {...editForm.register('fullName')}
              />
              <Controller
                name="role"
                control={editForm.control}
                render={({ field }) => (
                  <TextField select label="Role" fullWidth {...field}>
                    <MenuItem value="EMPLOYEE">Employee</MenuItem>
                    <MenuItem value="ADMIN">Admin</MenuItem>
                  </TextField>
                )}
              />
              <Controller
                name="enabled"
                control={editForm.control}
                render={({ field }) => (
                  <FormControlLabel
                    control={
                      <Switch checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />
                    }
                    label="Account enabled"
                  />
                )}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setEditingUser(null)} color="inherit">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={updateMutation.isPending}>
              {updateMutation.isPending ? 'Saving…' : 'Save Changes'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={Boolean(resettingUser)} onClose={() => setResettingUser(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Reset Password</DialogTitle>
        <Box
          component="form"
          onSubmit={resetForm.handleSubmit(
            (v) =>
              resettingUser &&
              resetPasswordMutation.mutate({ id: resettingUser.id, newPassword: v.newPassword }),
          )}
          noValidate
        >
          <DialogContent>
            <TextField
              label="New Password"
              type="password"
              fullWidth
              autoComplete="new-password"
              sx={{ mt: 0.5 }}
              error={Boolean(resetForm.formState.errors.newPassword)}
              helperText={
                resetForm.formState.errors.newPassword?.message ??
                'Minimum 8 characters with at least 1 letter and 1 digit'
              }
              {...resetForm.register('newPassword')}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setResettingUser(null)} color="inherit">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={resetPasswordMutation.isPending}>
              {resetPasswordMutation.isPending ? 'Resetting…' : 'Reset Password'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Toggle Status Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(togglingUser)}
        title={togglingUser?.enabled ? 'Disable user?' : 'Enable user?'}
        message={
          togglingUser?.enabled
            ? `Disable ${togglingUser.fullName} (${togglingUser.email})? They will no longer be able to sign in.`
            : `Re-enable ${togglingUser?.fullName} (${togglingUser?.email})?`
        }
        confirmLabel={togglingUser?.enabled ? 'Disable' : 'Enable'}
        confirmColor={togglingUser?.enabled ? 'warning' : 'primary'}
        loading={statusMutation.isPending}
        onConfirm={() =>
          togglingUser && statusMutation.mutate({ id: togglingUser.id, enabled: !togglingUser.enabled })
        }
        onCancel={() => setTogglingUser(null)}
      />
    </Box>
  );
}
