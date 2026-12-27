import { useId, useState, type FormEventHandler, type ReactNode } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, IconButton, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { ConfirmDialog } from './ConfirmDialog';

interface FormDialogProps {
  title: string;
  subtitle?: ReactNode;
  submitLabel: string;
  pendingLabel?: string;
  pending: boolean;
  /** Something was typed, so closing asks first. */
  dirty: boolean;
  /** The answer of the server when it refused. It stays here, next to what was typed. */
  error?: string | null;
  maxWidth?: 'xs' | 'sm' | 'md';
  onSubmit: FormEventHandler<HTMLFormElement>;
  onClose: () => void;
  children: ReactNode;
}

/** A form in the middle of the window. The page shows it only while it is open, so it always starts fresh. */
export function FormDialog({
  title, subtitle, submitLabel, pendingLabel = 'Saving…', pending, dirty, error, maxWidth = 'sm', onSubmit, onClose, children,
}: FormDialogProps) {
  const titleId = useId();
  const [asking, setAsking] = useState(false);
  const close = () => {
    if (pending) return;
    if (dirty) setAsking(true);
    else onClose();
  };

  return (
    <>
      <Dialog open onClose={close} maxWidth={maxWidth} fullWidth aria-labelledby={titleId}>
        <Box component="form" noValidate onSubmit={onSubmit} sx={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5, px: 3, pt: 2.25, pb: 1 }}>
            <Box sx={{ mr: 'auto', minWidth: 0 }}>
              <Typography id={titleId} variant="h6" component="h2">{title}</Typography>
              {subtitle ? <Typography component="div" color="text.secondary">{subtitle}</Typography> : null}
            </Box>
            <IconButton aria-label="Close" onClick={close} edge="end">
              <CloseIcon />
            </IconButton>
          </Box>
          <DialogContent sx={{ display: 'grid', gap: 2, alignContent: 'start', pt: '8px !important', pb: 3, '& > *': { minWidth: 0 } }}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            {children}
          </DialogContent>
          <DialogActions>
            <Button variant="outlined" onClick={close} disabled={pending}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={pending}>{pending ? pendingLabel : submitLabel}</Button>
          </DialogActions>
        </Box>
      </Dialog>
      <ConfirmDialog
        open={asking}
        title="Close without saving?"
        message="What you typed here will be lost."
        confirmLabel="Close without saving"
        cancelLabel="Keep editing"
        onConfirm={onClose}
        onCancel={() => setAsking(false)}
      />
    </>
  );
}

/** Two fields beside each other, below each other on a phone. */
export function FieldRow({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ display: 'grid', gap: 2, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' } }}>
      {children}
    </Box>
  );
}
