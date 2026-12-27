import { Box, Skeleton } from '@mui/material';

/** The totals of a report, side by side. */
export function KeyFigures({ entries }: { entries: readonly (readonly [string, string | undefined] | null)[] }) {
  return (
    <Box
      component="dl"
      sx={{
        m: 0,
        display: 'flex',
        flexWrap: 'wrap',
        gap: { xs: '12px 24px', md: '12px 40px' },
        '& dt': { fontSize: '0.8125rem', color: 'text.secondary' },
        '& dd': { m: 0, fontSize: '1.25rem', fontWeight: 650, letterSpacing: '-0.01em', fontVariantNumeric: 'tabular-nums' },
      }}
    >
      {entries.map((entry) =>
        entry ? (
          <div key={entry[0]}>
            <dt>{entry[0]}</dt>
            <dd>{entry[1] ?? <Skeleton width={90} />}</dd>
          </div>
        ) : null,
      )}
    </Box>
  );
}
