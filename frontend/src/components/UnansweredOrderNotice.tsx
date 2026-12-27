import { Alert, AlertTitle, Button, Stack } from '@mui/material';
import { Link } from 'react-router-dom';

interface UnansweredOrderNoticeProps {
  /** The basket is no longer the order that was sent. */
  changed: boolean;
  disabled: boolean;
  onRestore: () => void;
  onSaved: () => void;
}

/** Shown while nobody knows whether the last order was saved. */
export function UnansweredOrderNotice({ changed, disabled, onRestore, onSaved }: UnansweredOrderNoticeProps) {
  return (
    <Alert severity="warning">
      <AlertTitle>Your last order may have been saved</AlertTitle>
      {changed
        ? 'The server gave no clear answer. This basket is different, so it would be a second order. Check Orders first.'
        : 'The server gave no clear answer. Place order sends the same order again, and it is saved only once.'}
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 1 }}>
        <Button size="small" color="inherit" variant="outlined" component={Link} to="/orders">
          Check orders
        </Button>
        {changed ? (
          <Button size="small" color="inherit" disabled={disabled} onClick={onRestore}>
            Back to the last order
          </Button>
        ) : (
          <Button size="small" color="inherit" disabled={disabled} onClick={onSaved}>
            It was saved, empty the basket
          </Button>
        )}
      </Stack>
    </Alert>
  );
}
