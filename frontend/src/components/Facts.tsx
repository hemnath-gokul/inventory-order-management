import { Box } from '@mui/material';
import type { ReactNode } from 'react';

/** Names and values in two columns, for a panel. Entries without a value are left out. */
export function Facts({ entries }: { entries: readonly (readonly [string, ReactNode] | null)[] }) {
  return (
    <Box
      component="dl"
      sx={{
        m: 0,
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        gap: '14px 20px',
        '& dt': { fontSize: '0.8125rem', color: 'text.secondary' },
        '& dd': { m: 0, fontWeight: 550, overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' },
      }}
    >
      {entries.map((entry) =>
        entry ? (
          <div key={entry[0]}>
            <dt>{entry[0]}</dt>
            <dd>{entry[1]}</dd>
          </div>
        ) : null,
      )}
    </Box>
  );
}
