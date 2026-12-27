import { Box, Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material';
import type { StockMovementResponse } from '../api/types';
import { formatInteger, formatWhen } from '../utils/formatters';
import { NameCell } from './NameCell';

const KIND = { IN: 'Received', OUT: 'Sold', ADJUSTMENT: 'Corrected' } as const;

interface MovementTableProps {
  label: string;
  movements: StockMovementResponse[];
  showPerson?: boolean;
}

/** The stock account of a product, like a cash book: before, in, out, after. The newest is at the top. */
export function MovementTable({ label, movements, showPerson = false }: MovementTableProps) {
  return (
    <Table
      aria-label={label}
      sx={{
        '& td, & th': { px: { xs: 0.75, md: 1 } },
        '& td:not(:first-of-type), & th:not(:first-of-type)': { textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', width: { xs: 52, md: 92 } },
        '& td:last-of-type': { fontWeight: 650, borderLeft: '2px solid', borderLeftColor: 'text.primary' },
      }}
    >
      <TableHead>
        <TableRow>
          <TableCell>When and why</TableCell>
          <TableCell>Before</TableCell>
          <TableCell>In</TableCell>
          <TableCell>Out</TableCell>
          <TableCell>After</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {movements.map((movement) => {
          const change = movement.quantityAfter - movement.quantityBefore;
          const isOrder = movement.referenceType === 'ORDER' && movement.referenceId;
          const why = movement.reason || KIND[movement.type];
          return (
            <TableRow key={movement.id}>
              <TableCell>
                <NameCell
                  name={why}
                  to={isOrder ? `/orders/${movement.referenceId}` : undefined}
                  note={[
                    formatWhen(movement.createdAt),
                    movement.reason && !why.startsWith(KIND[movement.type]) && !isOrder ? KIND[movement.type].toLowerCase() : '',
                    showPerson ? movement.createdByEmail : '',
                  ].filter(Boolean).join(', ')}
                />
              </TableCell>
              <TableCell><Box component="span" sx={{ color: 'text.secondary' }}>{formatInteger(movement.quantityBefore)}</Box></TableCell>
              <TableCell>{change > 0 ? formatInteger(change) : ''}</TableCell>
              <TableCell>{change < 0 ? formatInteger(-change) : ''}</TableCell>
              <TableCell>{formatInteger(movement.quantityAfter)}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
