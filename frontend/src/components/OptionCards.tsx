import { Box, FormControlLabel, Radio, RadioGroup, Typography } from '@mui/material';

interface OptionCardsProps {
  legend: string;
  value: string;
  options: readonly (readonly [string, string])[];
  onChange: (value: string) => void;
}

/** One of two or three, each as a field of its own. */
export function OptionCards({ legend, value, options, onChange }: OptionCardsProps) {
  return (
    <Box component="fieldset" sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
      <Typography component="legend" sx={{ p: 0, mb: 0.625, fontSize: '0.875rem', fontWeight: 550 }}>{legend}</Typography>
      <RadioGroup value={value} onChange={(_event, next) => onChange(next)} sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' } }}>
        {options.map(([id, name]) => (
          <FormControlLabel
            key={id}
            value={id}
            control={<Radio size="small" />}
            label={name}
            sx={{
              m: 0,
              pr: 1.5,
              border: '1px solid',
              borderRadius: 1.5,
              borderColor: id === value ? 'primary.main' : 'surface.control',
              bgcolor: id === value ? 'accent.wash' : 'background.paper',
            }}
          />
        ))}
      </RadioGroup>
    </Box>
  );
}
