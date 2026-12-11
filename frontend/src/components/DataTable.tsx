import {
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
} from '@mui/material';
import type { ReactNode } from 'react';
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
  render: (row: T) => ReactNode;
}

interface DataTableProps<T> {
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
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  totalElements,
  page,
  rowsPerPage,
  sortField,
  sortDirection = 'asc',
  loading = false,
  error = null,
  onRetry,
  onPageChange,
  onRowsPerPageChange,
  onSortChange,
  onRowClick,
  emptyTitle,
  emptyDescription,
}: DataTableProps<T>) {
  return (
    <Paper sx={{ overflow: 'hidden' }}>
      {loading && rows.length === 0 ? (
        <LoadingState variant="table" />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : rows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <>
          <TableContainer>
            <Table size="medium" aria-label="Data table">
              <TableHead>
                <TableRow>
                  {columns.map((column) => (
                    <TableCell
                      key={column.id}
                      align={column.align ?? (column.numeric ? 'right' : 'left')}
                      sx={{ minWidth: column.minWidth }}
                    >
                      {column.sortField && onSortChange ? (
                        <TableSortLabel
                          active={sortField === column.sortField}
                          direction={sortField === column.sortField ? sortDirection : 'asc'}
                          onClick={() => onSortChange(column.sortField!)}
                        >
                          {column.label}
                        </TableSortLabel>
                      ) : (
                        column.label
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody sx={{ opacity: loading ? 0.6 : 1, transition: 'opacity 150ms ease' }}>
                {rows.map((row) => (
                  <TableRow
                    hover
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    sx={onRowClick ? { cursor: 'pointer' } : undefined}
                  >
                    {columns.map((column) => (
                      <TableCell
                        key={column.id}
                        align={column.align ?? (column.numeric ? 'right' : 'left')}
                        sx={column.numeric ? { fontVariantNumeric: 'tabular-nums' } : undefined}
                      >
                        {column.render(row)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={totalElements}
            page={page}
            rowsPerPage={rowsPerPage}
            rowsPerPageOptions={[10, 20, 50, 100]}
            onPageChange={(_event, newPage) => onPageChange(newPage)}
            onRowsPerPageChange={(event) => onRowsPerPageChange(parseInt(event.target.value, 10))}
          />
        </>
      )}
    </Paper>
  );
}
