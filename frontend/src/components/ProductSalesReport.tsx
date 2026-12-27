import { useQuery } from '@tanstack/react-query';
import { Box, MenuItem, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { reportsApi } from '../api/reportsApi';
import { useReportPeriod } from '../hooks/useReportPeriod';
import { formatInteger, formatRupees } from '../utils/formatters';
import { haveNetSales } from '../utils/netSales';
import { EmptyState } from './EmptyState';
import { Loaded } from './Loaded';
import { NameCell } from './NameCell';
import { Panel } from './Panel';
import { ReportPeriodBar } from './ReportPeriodBar';
import { Soft } from './Soft';

const NUMBER = { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const;
const NOTHING = <EmptyState title="Nothing sold in this period" description="Choose other dates. Pending and cancelled orders do not count." />;

/** After the discounts of the orders if the server knows it, with the amount before them below. */
function Amount({ revenue, netSales }: { revenue: number; netSales?: number }) {
  return (
    <>
      {formatRupees(netSales ?? revenue)}
      {netSales !== undefined && netSales !== revenue ? (
        <Box component="small" sx={{ display: 'block', color: 'text.secondary', fontSize: '0.8125rem' }}>{formatRupees(revenue)} before discounts</Box>
      ) : null}
    </>
  );
}

export function ProductSalesReport() {
  const period = useReportPeriod();
  const { from, to, top } = period;
  const enabled = !period.problem;
  const products = useQuery({
    queryKey: ['reports', 'top-products', from, to, top],
    queryFn: () => reportsApi.getTopProducts({ from, to, limit: top }),
    enabled,
  });
  const categories = useQuery({
    queryKey: ['reports', 'sales-by-category', from, to],
    queryFn: () => reportsApi.getSalesByCategory({ from, to }),
    enabled,
  });
  const largest = Math.max(1, ...(categories.data ?? []).map((one) => one.netSales ?? one.revenue));
  const beforeTax = <Typography variant="caption" color="text.secondary">Before tax</Typography>;

  return (
    <>
      <ReportPeriodBar period={period}>
        <TextField select size="small" label="How many products" value={top} onChange={(event) => period.setTop(Number(event.target.value))}>
          {[5, 10, 20, 50].map((count) => <MenuItem key={count} value={count}>Top {count}</MenuItem>)}
        </TextField>
      </ReportPeriodBar>
      {enabled ? (
        <Box sx={{ display: 'grid', gap: 2, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' } }}>
          <Panel title="Sales by category" aside={beforeTax}>
            <Loaded query={categories} rows={6}>
              {(rows) =>
                rows.length === 0 ? NOTHING : (
                  <TableContainer>
                    <Table aria-label="Sales by category">
                      <TableHead>
                        <TableRow>
                          <TableCell>Category</TableCell>
                          <TableCell aria-hidden="true" sx={{ width: '24%', px: 0, display: { xs: 'none', md: 'table-cell' } }} />
                          <TableCell align="right">{haveNetSales(rows) ? 'Net sales' : 'Sales'}</TableCell>
                          <TableCell align="right">Profit</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {rows.map((one) => (
                          <TableRow key={one.categoryId}>
                            <TableCell>
                              <NameCell name={one.categoryName} note={`${formatInteger(one.unitsSold)} sold in ${formatInteger(one.orderCount)} ${one.orderCount === 1 ? 'order' : 'orders'}`} />
                            </TableCell>
                            <TableCell aria-hidden="true" sx={{ px: 0, display: { xs: 'none', md: 'table-cell' } }}>
                              <Box sx={{ height: 8, borderRadius: 0.5, bgcolor: 'chart.bar', width: `${((one.netSales ?? one.revenue) / largest) * 100}%` }} />
                            </TableCell>
                            <TableCell align="right" sx={NUMBER}><Amount {...one} /></TableCell>
                            <TableCell align="right" sx={NUMBER}>{formatRupees(one.profit)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )
              }
            </Loaded>
          </Panel>
          <Panel title="Top products" aside={beforeTax}>
            <Loaded query={products} rows={6}>
              {(rows) =>
                rows.length === 0 ? NOTHING : (
                  <TableContainer>
                    <Table aria-label="Top products">
                      <TableHead>
                        <TableRow>
                          <TableCell>Product</TableCell>
                          <TableCell align="right">Sold</TableCell>
                          <TableCell align="right">{haveNetSales(rows) ? 'Net sales' : 'Sales'}</TableCell>
                          <TableCell align="right">Profit</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {rows.map((one) => (
                          <TableRow key={one.productId}>
                            <TableCell><NameCell name={one.name} note={`${one.sku}, ${one.categoryName}`} to={`/products?product=${one.productId}`} /></TableCell>
                            <TableCell align="right" sx={NUMBER}><Soft>{formatInteger(one.unitsSold)}</Soft></TableCell>
                            <TableCell align="right" sx={NUMBER}><Amount {...one} /></TableCell>
                            <TableCell align="right" sx={NUMBER}>{formatRupees(one.profit)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )
              }
            </Loaded>
          </Panel>
        </Box>
      ) : null}
    </>
  );
}
