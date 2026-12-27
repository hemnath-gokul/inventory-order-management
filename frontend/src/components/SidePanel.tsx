import { useId, type ReactNode } from 'react';
import { Box, Drawer, IconButton, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';

interface SidePanelProps {
  open: boolean;
  title: ReactNode;
  subtitle?: ReactNode;
  /** The buttons at the bottom. */
  actions?: ReactNode;
  width?: number;
  onClose: () => void;
  children: ReactNode;
}

/** Details beside the list, so that the place in the list stays. On a phone it fills the window. */
export function SidePanel({ open, title, subtitle, actions, width = 620, onClose, children }: SidePanelProps) {
  const titleId = useId();
  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-modal': true,
          'aria-labelledby': titleId,
          sx: { width: { xs: '100%', md: width }, maxWidth: '100%', border: 0, borderRadius: 0, boxShadow: 'shadow.dialog' },
        },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5, px: { xs: 2, md: 3 }, pt: 2.5, pb: 1.5 }}>
        <Box sx={{ mr: 'auto', minWidth: 0 }}>
          <Typography id={titleId} variant="h6" component="h2" sx={{ overflowWrap: 'anywhere' }}>
            {title}
          </Typography>
          {subtitle ? <Typography component="div" color="text.secondary">{subtitle}</Typography> : null}
        </Box>
        <IconButton aria-label="Close" onClick={onClose} edge="end">
          <CloseIcon />
        </IconButton>
      </Box>
      <Box sx={{ px: { xs: 2, md: 3 }, pt: 0.75, pb: 3, display: 'grid', gap: 2.25, alignContent: 'start', flex: '1 0 auto', '& > *': { minWidth: 0 } }}>
        {children}
      </Box>
      {actions ? (
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            gap: 1.25,
            px: { xs: 2, md: 3 },
            py: 1.75,
            borderTop: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
            position: 'sticky',
            bottom: 0,
          }}
        >
          {actions}
        </Box>
      ) : null}
    </Drawer>
  );
}
