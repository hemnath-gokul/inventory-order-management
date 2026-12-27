import { useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Autocomplete, TextField, type SxProps, type Theme } from '@mui/material';
import type { PageResponse } from '../api/types';
import { useDebounce } from '../hooks/useDebounce';

/** Where a SearchSelect gets its entries. The usual ones are in utils/selectSources.ts. */
export interface SelectSource<T> {
  key: readonly unknown[];
  list: (params: { page: number; size: number; search?: string }) => Promise<PageResponse<T>>;
  /** Finds the name of a chosen entry that is not on the first page, for example after a reload. */
  one?: (id: number) => Promise<T>;
  label: (item: T) => string;
}

interface Option<T> {
  id: string;
  label: string;
  item?: T;
  isHint?: boolean;
}

interface SearchSelectProps<T> {
  source: SelectSource<T>;
  label: ReactNode;
  /** For a field whose label stands somewhere else, for example in a table head. */
  ariaLabel?: string;
  placeholder?: string;
  autoFocus?: boolean;
  /** The id as text, or '' for none. */
  value: string;
  onChange: (id: string, item?: T) => void;
  /** Offers "none" under this name, for example "All Categories". */
  emptyLabel?: string;
  /** The name of the current value, when the page knows it already. */
  valueLabel?: string;
  size?: 'small' | 'medium';
  required?: boolean;
  error?: boolean;
  helperText?: string;
  sx?: SxProps<Theme>;
}

const SHOWN = 20;
const MIN_LETTERS = 2;

/**
 * A selection field that searches on the server, so every entry can be found and not only the first hundred.
 * It loads nothing until it is opened.
 */
export function SearchSelect<T extends { id: number }>({
  source, label, ariaLabel, placeholder, autoFocus, value, onChange, emptyLabel, valueLabel, size, required, error, helperText, sx,
}: SearchSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [chosen, setChosen] = useState<Option<T> | null>(null);

  const wanted = typed.trim().length >= MIN_LETTERS ? typed.trim() : '';
  const search = useDebounce(wanted, 300);
  const listQuery = useQuery({
    queryKey: [...source.key, 'select', search],
    queryFn: () => source.list({ page: 0, size: SHOWN, search: search || undefined }),
    enabled: open,
    // A change made in the app refreshes the list at once, through its key.
    staleTime: 30_000,
  });

  const found = (listQuery.data?.content ?? []).map((item) => toOption(source, item));
  const known = chosen?.id === value ? chosen : found.find((option) => option.id === value);
  const oneQuery = useQuery({
    queryKey: [...source.key, 'one', value],
    queryFn: () => source.one!(Number(value)),
    enabled: Boolean(value && source.one && !known && !valueLabel),
  });

  const none: Option<T> | null = emptyLabel ? { id: '', label: emptyLabel } : null;
  const shown = value ? known?.label ?? valueLabel ?? (oneQuery.data ? source.label(oneQuery.data) : '…') : emptyLabel;
  // The field compares objects. A new one at every drawing would put the old name over the text being typed.
  const selected = useMemo<Option<T> | null>(() => (shown === undefined ? null : { id: value, label: shown }), [value, shown]);

  // Never the answer to an earlier text: until the new one is there, the field says that it is searching.
  const waiting = listQuery.isLoading || search !== wanted;
  const options: Option<T>[] = waiting ? [] : [...(none && !search ? [none] : []), ...found];
  const hidden = (listQuery.data?.totalElements ?? 0) - found.length;
  if (!waiting && hidden > 0) {
    options.push({ id: 'hint', label: `${hidden.toLocaleString('en-IN')} more. Type to search.`, isHint: true });
  }

  return (
    <Autocomplete
      fullWidth
      size={size}
      sx={sx}
      open={open}
      onOpen={() => {
        setOpen(true);
        if (listQuery.isError) void listQuery.refetch();
      }}
      onClose={() => {
        setOpen(false);
        setTyped('');
      }}
      options={options}
      // The server has filtered already.
      filterOptions={(all) => all}
      loading={waiting}
      loadingText="Searching…"
      noOptionsText={listQuery.isError ? 'The list did not load. Open it again to retry.' : 'Nothing found'}
      value={selected as Option<T>}
      // Deleting the text only starts a new search. The choice stays until another one is made.
      disableClearable
      selectOnFocus
      handleHomeEndKeys
      getOptionLabel={(option) => option.label}
      getOptionKey={(option) => option.id}
      getOptionDisabled={(option) => Boolean(option.isHint)}
      isOptionEqualToValue={(option, current) => option.id === current.id}
      onInputChange={(_event, text, reason) => {
        if (reason === 'input') setTyped(text);
      }}
      onChange={(_event, option) => {
        setChosen(option);
        setTyped('');
        onChange(option.id, option.item);
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          inputProps={ariaLabel ? { ...params.inputProps, 'aria-label': ariaLabel } : params.inputProps}
          label={label}
          placeholder={placeholder}
          autoFocus={autoFocus}
          required={required}
          error={error}
          helperText={helperText}
        />
      )}
    />
  );
}

function toOption<T extends { id: number }>(source: SelectSource<T>, item: T): Option<T> {
  return { id: String(item.id), label: source.label(item), item };
}
