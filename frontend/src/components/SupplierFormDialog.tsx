import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { TextField } from '@mui/material';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { suppliersApi } from '../api/suppliersApi';
import type { SupplierResponse } from '../api/types';
import { useRefresh } from '../hooks/useRefresh';
import { useToast } from '../hooks/useToast';
import { extractErrorMessage } from '../utils/errorUtils';
import { FieldRow, FormDialog } from './FormDialog';
import { Optional } from './Optional';

const supplierSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(150, 'Max 150 characters'),
  contactPerson: z.string().trim().max(100, 'Max 100 characters'),
  email: z.string().trim().email('This is not a complete email address').max(150, 'Max 150 characters').or(z.literal('')),
  phone: z.string().trim().max(30, 'Max 30 characters'),
  address: z.string().trim().max(255, 'Max 255 characters'),
});

type SupplierValues = z.infer<typeof supplierSchema>;

interface SupplierFormDialogProps {
  /** Without a supplier, a new one is added. */
  supplier?: SupplierResponse;
  onSaved?: (supplier: SupplierResponse) => void;
  onClose: () => void;
}

export function SupplierFormDialog({ supplier, onSaved, onClose }: SupplierFormDialogProps) {
  const refresh = useRefresh();
  const { showSuccess } = useToast();
  const form = useForm<SupplierValues>({
    resolver: zodResolver(supplierSchema),
    defaultValues: {
      name: supplier?.name ?? '',
      contactPerson: supplier?.contactPerson ?? '',
      email: supplier?.email ?? '',
      phone: supplier?.phone ?? '',
      address: supplier?.address ?? '',
    },
  });
  const { errors, isDirty } = form.formState;

  const save = useMutation({
    mutationFn: ({ name, contactPerson, email, phone, address }: SupplierValues) => {
      const payload = {
        name,
        contactPerson: contactPerson || undefined,
        email: email || undefined,
        phone: phone || undefined,
        address: address || undefined,
      };
      return supplier ? suppliersApi.update(supplier.id, payload) : suppliersApi.create(payload);
    },
    onSuccess: (saved) => {
      refresh('suppliers', 'products', 'purchase-orders', 'purchase-order');
      showSuccess(supplier ? 'Supplier saved' : 'Supplier added');
      onSaved?.(saved);
      onClose();
    },
  });

  const field = (name: keyof SupplierValues) => ({
    autoComplete: 'off',
    error: Boolean(errors[name]),
    helperText: errors[name]?.message,
    ...form.register(name),
  });

  return (
    <FormDialog
      title={supplier ? 'Edit supplier' : 'Add supplier'}
      submitLabel={supplier ? 'Save supplier' : 'Add supplier'}
      pending={save.isPending}
      dirty={isDirty}
      error={save.error ? extractErrorMessage(save.error) : null}
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      onClose={onClose}
    >
      <TextField label="Name" autoFocus {...field('name')} />
      <TextField label={<Optional>Contact person</Optional>} {...field('contactPerson')} />
      <FieldRow>
        <TextField label={<Optional>Email</Optional>} type="email" {...field('email')} />
        <TextField label={<Optional>Phone</Optional>} type="tel" {...field('phone')} />
      </FieldRow>
      <TextField label={<Optional>Address</Optional>} multiline minRows={2} {...field('address')} />
    </FormDialog>
  );
}
