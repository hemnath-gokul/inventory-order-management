import { Box } from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import ScheduleIcon from '@mui/icons-material/Schedule';
import SouthWestIcon from '@mui/icons-material/SouthWest';
import NorthEastIcon from '@mui/icons-material/NorthEast';
import TuneIcon from '@mui/icons-material/Tune';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import type { SvgIconComponent } from '@mui/icons-material';
import type { ToneName } from '../utils/theme';

/** Every state of the application, once: its word, its color and its icon. */
const STATES = {
  IN_STOCK: ['In stock', 'success', CheckIcon],
  LOW_STOCK: ['Low', 'warning', WarningAmberIcon],
  OUT_OF_STOCK: ['Out of stock', 'error', BlockIcon],
  PENDING: ['Pending', 'warning', ScheduleIcon],
  COMPLETED: ['Completed', 'success', CheckIcon],
  CANCELLED: ['Cancelled', 'neutral', CloseIcon],
  DRAFT: ['Draft', 'neutral', EditOutlinedIcon],
  ORDERED: ['Ordered', 'info', LocalShippingOutlinedIcon],
  RECEIVED: ['Received', 'success', CheckIcon],
  ACTIVE: ['Active', 'success', CheckIcon],
  INACTIVE: ['Inactive', 'neutral', CloseIcon],
  DISABLED: ['Disabled', 'neutral', CloseIcon],
  IN: ['In', 'success', SouthWestIcon],
  OUT: ['Out', 'info', NorthEastIcon],
  ADJUSTMENT: ['Adjusted', 'warning', TuneIcon],
} as const satisfies Record<string, readonly [string, ToneName, SvgIconComponent]>;

export type StatusName = keyof typeof STATES;

export function StatusLabel({ status, label }: { status: StatusName; label?: string }) {
  const [word, tone, Icon] = STATES[status];
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.5,
        px: 1,
        py: '1px',
        pl: 0.75,
        borderRadius: 99,
        fontSize: '0.8125rem',
        fontWeight: 550,
        lineHeight: 1.5,
        whiteSpace: 'nowrap',
        color: `tone.${tone}.text`,
        bgcolor: `tone.${tone}.wash`,
      }}
    >
      <Icon aria-hidden="true" sx={{ fontSize: 14 }} />
      {label ?? word}
    </Box>
  );
}
