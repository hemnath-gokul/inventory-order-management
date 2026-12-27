import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { TextField } from '@mui/material';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { customersApi } from '../api/customersApi';
import type { CustomerResponse } from '../api/types';
import { useRefresh } from '../hooks/useRefresh';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { FieldRow, FormDialog } from './FormDialog';
import { Optional } from './Optional';

const customerSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(150, 'Max 150 characters'),
  email: z.string().trim().email('This is not a complete email address').max(150, 'Max 150 characters').or(z.literal('')),
  phone: z.string().trim().max(30, 'Max 30 characters'),
  address: z.string().trim().max(255, 'Max 255 characters'),
});

type CustomerValues = z.infer<typeof customerSchema>;

interface CustomerFormDialogProps {
  /** Without a customer, a new one is added. */
  customer?: CustomerResponse;
  onSaved?: (customer: CustomerResponse) => void;
  onClose: () => void;
}

export function CustomerFormDialog({ customer, onSaved, onClose }: CustomerFormDialogProps) {
  const refresh = useRefresh();
  const { showSuccess } = useToast();
  const form = useForm<CustomerValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: customer?.name ?? '',
      email: customer?.email ?? '',
      phone: customer?.phone ?? '',
      address: customer?.address ?? '',
    },
  });
  const { errors, isDirty } = form.formState;

  const save = useMutation({
    mutationFn: ({ name, email, phone, address }: CustomerValues) => {
      const payload = { name, email: email || undefined, phone: phone || undefined, address: address || undefined };
      return customer ? customersApi.update(customer.id, payload) : customersApi.create(payload);
    },
    onSuccess: (saved) => {
      refresh('customers', 'orders', 'order');
      showSuccess(customer ? 'Customer saved' : 'Customer added');
      onSaved?.(saved);
      onClose();
    },
  });

  const field = (name: keyof CustomerValues) => ({
    autoComplete: 'off',
    error: Boolean(errors[name]),
    helperText: errors[name]?.message,
    ...form.register(name),
  });

  return (
    <FormDialog
      title={customer ? 'Edit customer' : 'Add customer'}
      submitLabel={customer ? 'Save customer' : 'Add customer'}
      pending={save.isPending}
      dirty={isDirty}
      error={save.error ? extractErrorMessage(save.error) : null}
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      onClose={onClose}
    >
      <TextField label="Name" autoFocus {...field('name')} />
      <FieldRow>
        <TextField label={<Optional>Email</Optional>} type="email" {...field('email')} />
        <TextField label={<Optional>Phone</Optional>} type="tel" {...field('phone')} />
      </FieldRow>
      <TextField label={<Optional>Address</Optional>} multiline minRows={2} {...field('address')} />
    </FormDialog>
  );
}
