import { ToggleButton, ToggleButtonGroup, type SxProps, type Theme } from '@mui/material';

interface ChoiceProps<T extends string> {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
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
      {options.map(([id, name]) => (
        <ToggleButton key={id} value={id}>
          {name}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
