import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { CustomerRequest, CustomerResponse } from '../api/types';

const customerSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required').max(150, 'Max 150 characters'),
  email: z.string().trim().email('Enter a valid email address').max(150, 'Max 150 characters').optional().or(z.literal('')),
  phone: z.string().trim().max(30, 'Max 30 characters').optional().or(z.literal('')),
  address: z.string().trim().max(255, 'Max 255 characters').optional().or(z.literal('')),
});

type CustomerFormValues = z.infer<typeof customerSchema>;

interface CustomerFormDialogProps {
  open: boolean;
  customer?: CustomerResponse | null;
  loading?: boolean;
  onClose: () => void;
  onSubmit: (payload: CustomerRequest) => void;
}

export function CustomerFormDialog({
  open,
  customer = null,
  loading = false,
  onClose,
  onSubmit,
}: CustomerFormDialogProps) {
  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: { name: '', email: '', phone: '', address: '' },
  });

  useEffect(() => {
    if (open) {
      form.reset({
        name: customer?.name ?? '',
        email: customer?.email ?? '',
        phone: customer?.phone ?? '',
        address: customer?.address ?? '',
      });
    }
  }, [open, customer, form]);

  const handleValidSubmit = (values: CustomerFormValues) => {
    onSubmit({
      name: values.name,
      email: values.email || undefined,
      phone: values.phone || undefined,
      address: values.address || undefined,
    });
  };

  return (
    <Dialog open={open} onClose={() => !loading && onClose()} maxWidth="sm" fullWidth>
      <DialogTitle>{customer ? 'Edit Customer' : 'Add Customer'}</DialogTitle>
      <Box component="form" onSubmit={form.handleSubmit(handleValidSubmit)} noValidate>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <TextField
              label="Customer name"
              fullWidth
              autoFocus
              error={Boolean(form.formState.errors.name)}
              helperText={form.formState.errors.name?.message}
              {...form.register('name')}
            />
            <TextField
              label="Email"
              type="email"
              fullWidth
              error={Boolean(form.formState.errors.email)}
              helperText={form.formState.errors.email?.message}
              {...form.register('email')}
            />
            <TextField
              label="Phone"
              fullWidth
              error={Boolean(form.formState.errors.phone)}
              helperText={form.formState.errors.phone?.message}
              {...form.register('phone')}
            />
            <TextField
              label="Address"
              fullWidth
              multiline
              minRows={2}
              error={Boolean(form.formState.errors.address)}
              helperText={form.formState.errors.address?.message}
              {...form.register('address')}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={loading}>
            {loading ? 'Saving…' : customer ? 'Save Changes' : 'Create Customer'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
