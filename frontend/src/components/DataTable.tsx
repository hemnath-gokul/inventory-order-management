import {
  Box,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  MenuItem,
} from '@mui/material';
import type { ReactNode } from 'react';
import { useWindowSize } from '../hooks/useWindowSize';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { LoadingState } from './LoadingState';

export interface DataTableColumn<T> {
  id: string;
  label: string;
  sortField?: string;
  align?: 'left' | 'right' | 'center';
  numeric?: boolean;
  minWidth?: number;
  /** Leaves the table on a tablet, because others matter more. */
  wideOnly?: boolean;
  /**
   * The place in the two lines that a row becomes on a phone: name and main number above, state and note below,
   * then the buttons. Without a place, it is written below with its label.
   */
  phone?: 'name' | 'number' | 'note' | 'state' | 'actions' | 'hidden';
  render: (row: T) => ReactNode;
}

interface DataTableProps<T> {
  /** What the table contains, for screen readers. */
  label?: string;
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  totalElements: number;
  page: number;
  rowsPerPage: number;
  sortField?: string;
  sortDirection?: 'asc' | 'desc';
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onPageChange: (newPage: number) => void;
  onRowsPerPageChange: (newSize: number) => void;
  onSortChange?: (field: string) => void;
  onRowClick?: (row: T) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
}

export function DataTable<T>(props: DataTableProps<T>) {
  const {
    rows, totalElements, page, rowsPerPage, loading = false, error = null, onRetry, onPageChange, onRowsPerPageChange,
    emptyTitle, emptyDescription, emptyAction,
  } = props;
  const { isPhone, isNarrow } = useWindowSize();

  return (
    <Paper aria-busy={loading}>
      {loading && rows.length === 0 ? (
        <LoadingState variant="table" />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : rows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
      ) : (
        <>
          <Box sx={{ opacity: loading ? 0.6 : 1, transition: 'opacity 120ms ease' }}>
            {isPhone ? <PhoneRows {...props} /> : <WideTable {...props} columns={props.columns.filter((c) => !isNarrow || !c.wideOnly)} />}
          </Box>
          <TablePagination
            component="div"
            count={totalElements}
            page={page}
            rowsPerPage={rowsPerPage}
            rowsPerPageOptions={isPhone ? [] : [10, 20, 50, 100]}
            labelRowsPerPage="Rows"
            onPageChange={(_event, newPage) => onPageChange(newPage)}
            onRowsPerPageChange={(event) => onRowsPerPageChange(parseInt(event.target.value, 10))}
            sx={{ borderTop: '1px solid', borderColor: 'divider', color: 'text.secondary' }}
          />
        </>
      )}
    </Paper>
  );
}

function WideTable<T>({ label = 'Data table', columns, rows, rowKey, sortField, sortDirection = 'asc', onSortChange, onRowClick }: DataTableProps<T>) {
  return (
    // From a laptop on, the head stays below the top bar while the page scrolls.
    <TableContainer sx={{ overflowX: { xs: 'auto', lg: 'visible' } }}>
      <Table aria-label={label}>
        <TableHead
          sx={{
            '& th': { position: { lg: 'sticky' }, top: { lg: 57 }, zIndex: 3 },
            '& th:first-of-type': { borderTopLeftRadius: 8 },
            '& th:last-of-type': { borderTopRightRadius: 8 },
            '@media (max-height: 460px)': { '& th': { position: 'static' } },
          }}
        >
          <TableRow>
            {columns.map((column) => {
              const sorted = Boolean(column.sortField) && sortField === column.sortField;
              return (
                <TableCell
                  key={column.id}
                  align={column.align ?? (column.numeric ? 'right' : 'left')}
                  sortDirection={sorted ? sortDirection : false}
                  sx={{ minWidth: column.minWidth }}
                >
                  {column.sortField && onSortChange ? (
                    <TableSortLabel
                      active={sorted}
                      direction={sorted ? sortDirection : 'asc'}
                      onClick={() => onSortChange(column.sortField!)}
                    >
                      {column.label}
                    </TableSortLabel>
                  ) : (
                    column.label
                  )}
                </TableCell>
              );
            })}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row) => (
            <TableRow
              hover={Boolean(onRowClick)}
              key={rowKey(row)}
              onClick={onRowClick ? (event) => openUnlessControl(event, () => onRowClick(row)) : undefined}
              sx={onRowClick ? { cursor: 'pointer' } : undefined}
            >
              {columns.map((column) => (
                <TableCell
                  key={column.id}
                  align={column.align ?? (column.numeric ? 'right' : 'left')}
                  sx={{ height: 41, ...(column.numeric ? { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } : {}) }}
                >
                  {column.render(row)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

const PLACES = {
  name: { gridColumn: 1, gridRow: 1, fontWeight: 550 },
  number: { gridColumn: 2, gridRow: 1, textAlign: 'right' },
  note: { gridColumn: 1, gridRow: 2, color: 'text.secondary', fontSize: '0.8125rem' },
  state: { gridColumn: 2, gridRow: 2, textAlign: 'right' },
} as const;

/** The same rows in two lines each. The sorting is a list, because there is no table head to touch. */
function PhoneRows<T>({ label = 'Data table', columns, rows, rowKey, sortField, sortDirection = 'asc', onSortChange, onRowClick }: DataTableProps<T>) {
  const sortable = columns.filter((column) => column.sortField);
  const plain = columns.filter((column) => !column.phone);
  const actions = columns.find((column) => column.phone === 'actions');
  return (
    <>
      {onSortChange && sortable.length > 0 ? (
        <Box sx={{ display: 'flex', gap: 1, p: 1.25, borderBottom: '1px solid', borderColor: 'divider' }}>
          <TextField
            select
            size="small"
            fullWidth
            slotProps={{ select: { SelectDisplayProps: { 'aria-label': 'Sort by' } } }}
            value={sortable.some((column) => column.sortField === sortField) ? sortField : ''}
            onChange={(event) => onSortChange(event.target.value)}
          >
            {sortable.map((column) => (
              <MenuItem key={column.id} value={column.sortField}>
                {column.label}
              </MenuItem>
            ))}
          </TextField>
          <TableSortLabel
            active
            direction={sortDirection}
            onClick={() => sortField && onSortChange(sortField)}
            aria-label={sortDirection === 'asc' ? 'Smallest first. Turn around' : 'Largest first. Turn around'}
            sx={{ minWidth: 40, justifyContent: 'center' }}
          />
        </Box>
      ) : null}
      <Box component="ul" aria-label={label} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {rows.map((row) => (
          <Box
            component="li"
            key={rowKey(row)}
            onClick={onRowClick ? (event: React.MouseEvent) => openUnlessControl(event, () => onRowClick(row)) : undefined}
            sx={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) auto',
              gap: '4px 14px',
              alignItems: 'center',
              px: 1.75,
              py: 1.25,
              borderBottom: '1px solid',
              borderColor: 'divider',
              '&:last-of-type': { borderBottom: 0 },
            }}
          >
            {columns.map((column) =>
              column.phone && column.phone !== 'hidden' && column.phone !== 'actions' ? (
                <Box key={column.id} sx={{ minWidth: 0, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere', ...PLACES[column.phone] }}>
                  {column.render(row)}
                </Box>
              ) : null,
            )}
            {plain.map((column) => (
              <Box key={column.id} sx={{ gridColumn: '1 / -1', display: 'flex', gap: 1, fontSize: '0.8125rem' }}>
                <Box component="span" sx={{ color: 'text.secondary' }}>{column.label}:</Box>
                <Box component="span" sx={{ minWidth: 0 }}>{column.render(row)}</Box>
              </Box>
            ))}
            {actions ? (
              <Box sx={{ gridColumn: '1 / -1', '& > .MuiStack-root': { justifyContent: 'flex-start', ml: -0.75 } }}>{actions.render(row)}</Box>
            ) : null}
          </Box>
        ))}
      </Box>
    </>
  );
}

/** A click on a button or link in the row is meant for that button, not for the row. */
function openUnlessControl(event: React.MouseEvent, open: () => void) {
  if (!(event.target as HTMLElement).closest('a, button, input, [role="dialog"], .MuiBackdrop-root')) {
    open();
  }
}
