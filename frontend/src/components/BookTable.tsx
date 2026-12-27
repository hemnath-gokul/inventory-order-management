import { Table, TableBody, TableHead, type SxProps, type Theme } from '@mui/material';
import type { ReactNode } from 'react';

interface BookTableProps {
  label: string;
  head: ReactNode;
  /** A double line below the last row, where a total follows. */
  closed?: boolean;
  sx?: SxProps<Theme>;
  children: ReactNode;
}

/** The small table inside a panel or a form. It starts and ends at the edge of the text around it. */
export function BookTable({ label, head, closed = false, sx, children }: BookTableProps) {
  return (
    <Table
      aria-label={label}
      sx={[
        {
          '&& tr > .MuiTableCell-root': { px: 0, bgcolor: 'transparent' },
          '&& tr > .MuiTableCell-root:not(:first-of-type)': { pl: 1.5, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' },
        },
        closed ? { '& tbody tr:last-of-type td': { borderBottom: '3px double', borderColor: 'text.secondary' } } : {},
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <TableHead>{head}</TableHead>
      <TableBody>{children}</TableBody>
    </Table>
  );
}
