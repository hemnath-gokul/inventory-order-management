import { ToggleButton, ToggleButtonGroup, type SxProps, type Theme } from '@mui/material';
import { formatInteger } from '../utils/formatters';

interface ChoiceProps<T extends string> {
  label: string;
  value: T;
  /** The value, its name, and how many there are. */
  options: readonly (readonly [T, string, number?])[];
  onChange: (value: T) => void;
  sx?: SxProps<Theme>;
}

/** Choose one of a few, all visible. */
export function Choice<T extends string>({ label, value, options, onChange, sx }: ChoiceProps<T>) {
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      aria-label={label}
      value={value}
      onChange={(_event, next: T | null) => {
        if (next !== null) onChange(next);
      }}
      sx={sx}
    >
      {options.map(([id, name, count]) => (
        <ToggleButton key={id} value={id} sx={{ whiteSpace: 'pre', fontVariantNumeric: 'tabular-nums' }}>
          {count === undefined ? name : `${name}  ${formatInteger(count)}`}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
