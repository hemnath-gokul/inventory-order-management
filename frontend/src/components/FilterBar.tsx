import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Badge, Box, Button, InputAdornment, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import TuneIcon from '@mui/icons-material/Tune';
import { useWindowSize } from '../hooks/useWindowSize';

const HIDDEN = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' } as const;

interface SearchFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

/** Tells the page about the text after a short pause, so that not every letter asks the server. */
export function SearchField({ label, value, onChange }: SearchFieldProps) {
  const [text, setText] = useState(value);
  const told = useRef(value);
  const timer = useRef<number>();

  useEffect(() => {
    // Changed from outside, for example by "Clear filters" or the back button.
    if (value !== told.current) {
      told.current = value;
      window.clearTimeout(timer.current);
      setText(value);
    }
  }, [value]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <TextField
      size="small"
      type="search"
      placeholder={label}
      value={text}
      onChange={(event) => {
        const next = event.target.value;
        setText(next);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
          told.current = next.trim();
          onChange(next.trim());
        }, 350);
      }}
      slotProps={{
        htmlInput: { 'aria-label': label, maxLength: 100 },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" />
            </InputAdornment>
          ),
        },
      }}
      sx={{ flex: { xs: '1 1 200px', md: '1 1 150px' }, maxWidth: { md: 330 } }}
    />
  );
}

interface FilterBarProps {
  search?: SearchFieldProps;
  /** How many filters are set, without the search text. */
  active?: number;
  onClear?: () => void;
  children?: ReactNode;
}

/** The filters above a list, in one row. On a phone they are behind a button. */
export function FilterBar({ search, active = 0, onClear, children }: FilterBarProps) {
  const { isPhone } = useWindowSize();
  const [open, setOpen] = useState(false);
  const canClear = onClear && (active > 0 || Boolean(search?.value));

  return (
    <Box role="search" className="no-print" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1.5, alignItems: 'center' }}>
      {search ? <SearchField {...search} /> : null}
      {isPhone && children ? (
        <Badge badgeContent={active} color="primary">
          <Button variant="outlined" startIcon={<TuneIcon />} aria-expanded={open} onClick={() => setOpen(!open)}>
            Filters
          </Button>
        </Badge>
      ) : null}
      {!isPhone || open ? (
        <Box
          sx={{
            // On a wide window the filters stand in the same row as the search.
            display: { xs: 'grid', md: 'contents' },
            gap: 1,
            width: '100%',
            '& > .MuiTextField-root, & > .MuiAutocomplete-root': { width: { xs: '100%', md: 160 }, minWidth: 0 },
            // The first entry says what the field is for ("All categories"), so the label is only for screen readers.
            '& .MuiInputLabel-root': HIDDEN,
          }}
        >
          {children}
          {canClear ? <Button onClick={onClear}>Clear filters</Button> : null}
        </Box>
      ) : null}
    </Box>
  );
}

interface DateRangeProps {
  from: string;
  to: string;
  onChange: (name: 'from' | 'to', value: string) => void;
}

/** Two days, both included. */
export function DateRange({ from, to, onChange }: DateRangeProps) {
  const field = (name: 'from' | 'to', value: string, label: string) => (
    <TextField
      size="small"
      type="date"
      value={value}
      onChange={(event) => onChange(name, event.target.value)}
      slotProps={{ htmlInput: { 'aria-label': label, ...(name === 'from' ? { max: to || undefined } : { min: from || undefined }) } }}
      sx={{ flex: { xs: 1, md: '0 0 142px' }, minWidth: 0 }}
    />
  );
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'text.secondary' }}>
      <span aria-hidden="true">From</span>
      {field('from', from, 'From')}
      <span aria-hidden="true">to</span>
      {field('to', to, 'To')}
    </Box>
  );
}
