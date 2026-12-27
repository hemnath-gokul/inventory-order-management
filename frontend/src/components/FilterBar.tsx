import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Badge, Box, Button, InputAdornment, TextField } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import TuneIcon from '@mui/icons-material/Tune';
import { useWindowSize } from '../hooks/useWindowSize';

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
      sx={{ flex: '1 1 200px', maxWidth: { md: 330 } }}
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
            display: { xs: 'grid', md: 'flex' },
            flexWrap: 'wrap',
            gap: 1,
            width: { xs: '100%', md: 'auto' },
            '& > .MuiTextField-root, & > .MuiAutocomplete-root': { width: { xs: '100%', md: 168 }, minWidth: 0 },
          }}
        >
          {children}
          {canClear ? <Button onClick={onClear}>Clear filters</Button> : null}
        </Box>
      ) : null}
    </Box>
  );
}
