import { Button, IconButton, Tooltip, type ButtonProps, type IconButtonProps } from '@mui/material';
import { useAuth } from '../hooks/useAuth';

const REASON = 'The demo is read-only';

/**
 * A button that changes data. In the demo it stays visible and says why it does nothing. That is only a help:
 * the server refuses every change of the demo, whatever the browser sends.
 */
export function GuardedButton({ reason = REASON, ...props }: ButtonProps & { reason?: string }) {
  const isDemo = useAuth().user?.role === 'ROLE_DEMO';
  if (!isDemo) return <Button {...props} />;
  const { variant, size, fullWidth, startIcon, sx, children } = props;
  return (
    <Tooltip title={reason} describeChild>
      <Button
        variant={variant}
        size={size}
        fullWidth={fullWidth}
        startIcon={startIcon}
        color="inherit"
        aria-disabled="true"
        sx={[
          { color: 'text.secondary', bgcolor: variant === 'contained' ? 'surface.sunk' : undefined, cursor: 'not-allowed', '&:hover': { bgcolor: 'surface.sunk' } },
          ...(Array.isArray(sx) ? sx : [sx]),
        ]}
      >
        {children}
      </Button>
    </Tooltip>
  );
}

export function GuardedIconButton({ label, ...props }: IconButtonProps & { label: string }) {
  const isDemo = useAuth().user?.role === 'ROLE_DEMO';
  return (
    <Tooltip title={isDemo ? REASON : label.split(":")[0]} describeChild={isDemo}>
      {isDemo ? (
        <IconButton size={props.size} aria-label={label} aria-disabled="true" sx={{ color: 'surface.control', cursor: 'not-allowed' }}>
          {props.children}
        </IconButton>
      ) : (
        <IconButton {...props} aria-label={label} />
      )}
    </Tooltip>
  );
}
