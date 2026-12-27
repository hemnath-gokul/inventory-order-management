import { useState } from 'react';
import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip } from '@mui/material';
import { formatCurrency, formatCurrencyCompact, formatInteger } from '../utils/formatters';
import { axisSteps, type SalesPoint } from '../utils/salesPeriods';

interface SalesChartProps {
  points: SalesPoint[];
  /** What the short line above a column means. Without it, nothing is compared. */
  markLabel?: string;
  asTable?: boolean;
}

const HEIGHT = 176;
const HIDDEN = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)' } as const;

function describe(point: SalesPoint, markLabel?: string) {
  return `${point.label}: sales ${formatCurrency(point.revenue)}, ${formatInteger(point.orders)} ${point.orders === 1 ? 'order' : 'orders'}.${markLabel ? ` ${markLabel}: ${formatCurrency(point.before)}` : ''}`;
}

/** Columns for the sales, a short line for the period before. The arrow keys read the columns one by one. */
export function SalesChart({ points, markLabel, asTable = false }: SalesChartProps) {
  const [active, setActive] = useState<number | null>(null);

  if (asTable) {
    return (
      <TableContainer sx={{ maxHeight: 330 }}>
        <Table size="small" stickyHeader aria-label="Sales for each period">
          <TableHead>
            <TableRow>
              <TableCell>Period</TableCell>
              <TableCell align="right">Sales</TableCell>
              <TableCell align="right">Orders</TableCell>
              {markLabel ? <TableCell align="right">{markLabel}</TableCell> : null}
            </TableRow>
          </TableHead>
          <TableBody>
            {points.map((point) => (
              <TableRow key={point.key}>
                <TableCell>{point.label}</TableCell>
                <TableCell align="right">{formatCurrency(point.revenue)}</TableCell>
                <TableCell align="right">{formatInteger(point.orders)}</TableCell>
                {markLabel ? <TableCell align="right" sx={{ color: 'text.secondary' }}>{formatCurrency(point.before)}</TableCell> : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    );
  }

  const steps = axisSteps(Math.max(...points.flatMap((point) => [point.revenue, point.before ?? 0])));
  const top = steps[steps.length - 1] ?? 1;
  const many = points.length > 12;
  const every = many ? Math.max(5, Math.ceil(points.length / 8)) : 1;
  const share = (value: number) => `${Math.max(0, (value / top) * 100)}%`;

  return (
    <Box>
      <Box sx={{ pl: 5.5 }}>
        <Box
          tabIndex={0}
          role="group"
          aria-label="Sales chart. Use the left and right arrow keys to read each column. The table has the same numbers."
          onKeyDown={(event) => {
            const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
            if (move === undefined) return;
            event.preventDefault();
            setActive((current) => (current === null ? (move > 0 ? 0 : points.length - 1) : Math.min(points.length - 1, Math.max(0, current + move))));
          }}
          onBlur={() => setActive(null)}
          onMouseLeave={() => setActive(null)}
          sx={{ position: 'relative', height: HEIGHT, display: 'flex', borderBottom: '1px solid', borderColor: 'surface.control' }}
        >
          {steps.map((step) => (
            <Box key={step} aria-hidden="true" sx={{ position: 'absolute', left: 0, right: 0, bottom: share(step), borderTop: '1px solid', borderColor: 'divider' }}>
              <Box component="span" sx={{ position: 'absolute', right: '100%', top: -10, pr: 1, fontSize: '0.78rem', color: 'text.secondary', whiteSpace: 'nowrap' }}>
                {formatCurrencyCompact(step)}
              </Box>
            </Box>
          ))}
          {points.map((point, index) => (
            <Tooltip
              key={point.key}
              open={active === index}
              placement="top"
              title={
                <>
                  <strong>{point.label}</strong>
                  <br />
                  Sales {formatCurrency(point.revenue)}
                  <br />
                  {formatInteger(point.orders)} {point.orders === 1 ? 'order' : 'orders'}
                  {markLabel ? <><br />{markLabel} {formatCurrency(point.before)}</> : null}
                </>
              }
            >
              <Box
                data-testid="sales-column"
                onMouseEnter={() => setActive(index)}
                onClick={() => setActive(index)}
                sx={{ flex: 1, position: 'relative', bgcolor: active === index ? 'surface.sunk' : undefined }}
              >
                <Box
                  sx={{
                    position: 'absolute', bottom: 0, left: '50%', transform: 'translateX(-50%)',
                    width: many ? '62%' : 'min(56%, 26px)', height: share(point.revenue), bgcolor: 'chart.bar', borderRadius: '3px 3px 0 0',
                  }}
                />
                {point.before ? (
                  <Box
                    sx={{
                      position: 'absolute', bottom: share(point.before), left: '50%', transform: 'translate(-50%, 50%)',
                      width: many ? '90%' : 'min(80%, 34px)', height: 4, bgcolor: 'chart.mark', border: '1px solid', borderColor: 'background.paper', borderWidth: '1px 0',
                    }}
                  />
                ) : null}
              </Box>
            </Tooltip>
          ))}
        </Box>
        <Box aria-hidden="true" sx={{ display: 'flex', mt: 0.75 }}>
          {points.map((point, index) => (
            <Box key={point.key} sx={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'center', fontSize: '0.78rem', color: 'text.secondary', whiteSpace: 'nowrap' }}>
              <span>{(points.length - 1 - index) % every === 0 ? point.short : ''}</span>
            </Box>
          ))}
        </Box>
      </Box>
      <Box aria-live="polite" sx={HIDDEN}>
        {active === null ? '' : describe(points[active], markLabel)}
      </Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mt: 1.25, fontSize: '0.8125rem', color: 'text.secondary', '& > span': { display: 'inline-flex', alignItems: 'center', gap: 0.75 } }}>
        <span>
          <Box sx={{ width: 10, height: 10, borderRadius: 0.35, bgcolor: 'chart.bar' }} />
          Sales
        </span>
        {markLabel ? (
          <span>
            <Box sx={{ width: 14, height: 2, bgcolor: 'chart.mark' }} />
            {markLabel}
          </span>
        ) : null}
      </Box>
    </Box>
  );
}
