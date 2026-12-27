import { useQuery } from '@tanstack/react-query';
import { Box, MenuItem, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { reportsApi } from '../api/reportsApi';
import type { SalesGroupBy, SalesReportRowResponse } from '../api/types';
import { useReportPeriod } from '../hooks/useReportPeriod';
import { formatCurrency, formatInteger } from '../utils/formatters';
import { haveNetSales } from '../utils/netSales';
import { periodsBetween, RANGE_WORDS, salesPoints, salesRequests, type SalesPoint } from '../utils/salesPeriods';
import { Compared } from './Compared';
import { EmptyState } from './EmptyState';
import { KeyFigures } from './KeyFigures';
import { Loaded } from './Loaded';
import { Panel } from './Panel';
import { ReportPeriodBar } from './ReportPeriodBar';
import { SalesChart } from './SalesChart';
import { Soft } from './Soft';

/** More columns than this cannot be told apart. */
const MOST_COLUMNS = 100;
const NUMBER = { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const;
const WIDE = { ...NUMBER, display: { xs: 'none', md: 'table-cell' } } as const;
const WIDEST = { ...NUMBER, display: { xs: 'none', lg: 'table-cell' } } as const;

export function SalesReport() {
  const period = useReportPeriod();
  const { range, today, from, to, groupBy, compares } = period;

  const query = useQuery({
    queryKey: ['reports', 'sales', from, to, groupBy, compares],
    queryFn: async () => {
      const parts = compares ? salesRequests(range, today).parts : [{ from, to }];
      return (await Promise.all(parts.map((part) => reportsApi.getSalesReport({ ...part, groupBy })))).flat();
    },
    enabled: !period.problem,
  });

  return (
    <>
      <ReportPeriodBar period={period}>
        <TextField
          select
          size="small"
          label="Group by"
          value={groupBy}
          onChange={(event) => period.setGroupBy(event.target.value as SalesGroupBy)}
        >
          <MenuItem value="DAY">By day</MenuItem>
          <MenuItem value="WEEK">By week</MenuItem>
          <MenuItem value="MONTH">By month</MenuItem>
        </TextField>
      </ReportPeriodBar>
      {period.problem ? null : (
        <Loaded query={query} rows={6}>
          {(rows) => {
            const byPeriod = new Map(rows.map((row) => [row.period, row]));
            const periods = periodsBetween(from, to, groupBy).map((one) => ({ ...one, row: byPeriod.get(one.key) }));
            const sold = periods.flatMap(({ row }) => row ?? []);
            if (sold.length === 0) {
              return (
                <Paper>
                  <EmptyState title="No completed sales in this period" description="Choose other dates. Pending and cancelled orders do not count." />
                </Paper>
              );
            }
            const sum = (value: (row: SalesReportRowResponse) => number | undefined) => sold.reduce((total, row) => total + (value(row) ?? 0), 0);
            const sales = sum((row) => row.revenue);
            const orders = sum((row) => row.orderCount);
            const withNet = haveNetSales(sold);
            const points: SalesPoint[] = compares
              ? salesPoints(range, today, rows)
              : periods.map(({ row, ...one }) => ({ ...one, revenue: row?.revenue ?? 0, orders: row?.orderCount ?? 0 }));
            const words = RANGE_WORDS[range];
            return (
              <Box sx={{ display: 'grid', gap: 2, '& > *': { minWidth: 0 } }}>
                <Panel title="Sales, tax included">
                  <Box sx={{ display: 'grid', gap: 2, px: 2, pb: 2, '& > *': { minWidth: 0 } }}>
                    <KeyFigures
                      entries={[
                        ['Sales', formatCurrency(sales)],
                        ['Orders', formatInteger(orders)],
                        ['Average order', formatCurrency(sales / orders)],
                        withNet ? ['Tax', formatCurrency(sum((row) => row.tax))] : null,
                        withNet ? ['Net sales', formatCurrency(sum((row) => row.netSales))] : null,
                        ['Cost', formatCurrency(sum((row) => row.cost))],
                        ['Profit', formatCurrency(sum((row) => row.profit))],
                      ]}
                    />
                    <Typography sx={{ fontSize: '0.875rem', color: 'text.secondary' }}>
                      {compares ? <><Compared now={sales} before={points.reduce((total, point) => total + (point.before ?? 0), 0)} than={words.before} />. </> : null}
                      {withNet ? 'Net sales are after discounts and without tax. Profit is net sales minus cost.' : null}
                    </Typography>
                    {points.length > MOST_COLUMNS ? (
                      <Typography color="text.secondary">Choose “By week” or “By month” to see the chart.</Typography>
                    ) : (
                      <SalesChart points={points} markLabel={compares ? words.mark : undefined} />
                    )}
                  </Box>
                </Panel>
                <Paper>
                  <TableContainer>
                    <Table aria-label="Sales for each period">
                      <TableHead>
                        <TableRow>
                          <TableCell>Period</TableCell>
                          <TableCell align="right">Orders</TableCell>
                          <TableCell align="right">Sales</TableCell>
                          <TableCell align="right" sx={WIDEST}>Average order</TableCell>
                          {withNet ? <TableCell align="right" sx={WIDEST}>Tax</TableCell> : null}
                          {withNet ? <TableCell align="right" sx={WIDE}>Net sales</TableCell> : null}
                          <TableCell align="right" sx={WIDE}>Cost</TableCell>
                          <TableCell align="right">Profit</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {periods.map(({ key, label, row }) => (
                          <TableRow key={key}>
                            <TableCell>{label}</TableCell>
                            <TableCell align="right" sx={NUMBER}>{formatInteger(row?.orderCount ?? 0)}</TableCell>
                            <TableCell align="right" sx={{ ...NUMBER, fontWeight: 600 }}>{formatCurrency(row?.revenue ?? 0)}</TableCell>
                            <TableCell align="right" sx={WIDEST}>{row ? formatCurrency(row.averageOrderValue) : <Soft>No orders</Soft>}</TableCell>
                            {withNet ? <TableCell align="right" sx={WIDEST}>{formatCurrency(row?.tax ?? 0)}</TableCell> : null}
                            {withNet ? <TableCell align="right" sx={WIDE}>{formatCurrency(row?.netSales ?? 0)}</TableCell> : null}
                            <TableCell align="right" sx={WIDE}>{formatCurrency(row?.cost ?? 0)}</TableCell>
                            <TableCell align="right" sx={NUMBER}>{formatCurrency(row?.profit ?? 0)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Paper>
              </Box>
            );
          }}
        </Loaded>
      )}
    </>
  );
}
