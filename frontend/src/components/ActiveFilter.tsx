import { MenuItem, TextField } from '@mui/material';

/** Filters a list by active and inactive entries: '' for both, 'yes' or 'no'. */
export function ActiveFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <TextField select size="small" label="Active or inactive" value={value} onChange={(event) => onChange(event.target.value)} slotProps={{ select: { displayEmpty: true } }} sx={{ '&&': { width: { md: 200 } } }}>
      <MenuItem value="">Active and inactive</MenuItem>
      <MenuItem value="yes">Active</MenuItem>
      <MenuItem value="no">Inactive</MenuItem>
    </TextField>
  );
}
