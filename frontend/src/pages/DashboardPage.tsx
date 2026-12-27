import { lazy, Suspense, useState, type ReactNode } from 'react';
import { useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { Box, Button, ButtonBase, Link, Skeleton, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { ordersApi } from '../api/ordersApi';
import { reportsApi } from '../api/reportsApi';
import type { DashboardSummaryResponse, OrderStatus } from '../api/types';
import { Choice } from '../components/Choice';
import { Compared } from '../components/Compared';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { PageTitle } from '../components/PageHeader';
import { Panel } from '../components/Panel';
import { SalesChart } from '../components/SalesChart';
import { SampleDataBanner } from '../components/SampleDataBanner';
import { StatusLabel } from '../components/StatusLabel';
import type { ReceivedProduct } from '../components/StockDialogs';
import { StockLevel } from '../components/StockLevel';
import { usePermissions } from '../hooks/usePermissions';
import { useWindowSize } from '../hooks/useWindowSize';
import { extractErrorMessage } from '../utils/errorUtils';
import { daysAgoDateParam, formatCurrency, formatInteger, formatRupees, formatWhen, toEndOfDayIso, toStartOfDayIso } from '../utils/formatters';
import { addDays, RANGE_WORDS, SALES_RANGES, salesPoints, salesRequests, type SalesPoint, type SalesRange } from '../utils/salesPeriods';

const WATCHED = 6;
const STATUSES: [OrderStatus, string, string][] = [
  ['COMPLETED', 'Completed', 'tone.success.bar'],
  ['PENDING', 'Pending', 'tone.warning.bar'],
  ['CANCELLED', 'Cancelled', 'tone.neutral.bar'],
];

const longDate = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' });
const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' });
const asDay = (date: string) => new Date(`${date}T00:00:00Z`);
const needStock = (count: number) => `${formatInteger(count)} ${count === 1 ? 'product needs' : 'products need'} stock`;

// Loaded when it is needed, so that the first page stays small.
const ReceiveDialog = lazy(() => import('../components/StockDialogs').then((m) => ({ default: m.ReceiveDialog })));

export function DashboardPage() {
  const { isAdmin, canViewAdminData, canWrite } = usePermissions();
  const { isPhone } = useWindowSize();
  const [range, setRange] = useState<SalesRange>('7');
  const [receiving, setReceiving] = useState<ReceivedProduct | 'any' | null>(null);
  const today = daysAgoDateParam(0);
  const sales = salesRequests(range, today);
  const from = range === '12' ? sales.parts[0].from : addDays(today, 1 - Number(range));

  const summaryQuery = useQuery({ queryKey: ['dashboard', 'summary'], queryFn: reportsApi.getDashboardSummary });
  const lowStockQuery = useQuery({
    queryKey: ['dashboard', 'low-stock'],
    queryFn: () => reportsApi.getLowStock({ page: 0, size: WATCHED, sort: 'quantity,asc' }),
  });
  const recentQuery = useQuery({
    queryKey: ['orders', 'recent'],
    queryFn: () => ordersApi.list({ page: 0, size: 6, sort: 'createdAt,desc' }),
  });
  const salesQuery = useQuery({
    queryKey: ['dashboard', 'sales', range, today],
    queryFn: async () =>
      salesPoints(
        range,
        today,
        (await Promise.all(sales.parts.map((part) => reportsApi.getSalesReport({ ...part, groupBy: sales.groupBy })))).flat(),
      ),
    enabled: canViewAdminData,
  });
  const topQuery = useQuery({
    queryKey: ['dashboard', 'top-products', from, today],
    queryFn: () => reportsApi.getTopProducts({ from, to: today, limit: 6 }),
    enabled: canViewAdminData,
  });
  const statusQueries = useQueries({
    queries: STATUSES.map(([status]) => ({
      queryKey: ['orders', 'count', status, from, today],
      queryFn: () =>
        ordersApi.list({ status, dateFrom: toStartOfDayIso(from), dateTo: toEndOfDayIso(today), page: 0, size: 1 }),
      enabled: canViewAdminData,
    })),
  });

  const summary = summaryQuery.data;
  // The server counts a product either as low or as out of stock.
  const lowCount = summary ? summary.lowStockCount + summary.outOfStockCount : 0;
  const lowText = summary
    ? `${formatInteger(summary.lowStockCount)} low, ${formatInteger(summary.outOfStockCount)} out of stock`
    : '';
  const isNewShop =
    canViewAdminData && summary?.totalInventoryValue === 0 && recentQuery.data?.totalElements === 0 && lowCount === 0;
  const rangeChoice = (label: string, onBand: boolean) => (
    <Choice label={label} value={range} options={SALES_RANGES} onChange={setRange} sx={onBand ? bandChoice : { width: '100%', '& button': { flex: 1 } }} />
  );

  return (
    <Box sx={{ mt: { xs: -2, md: -2.75 }, '&:not(:first-of-type)': { mt: 0 } }}>
      <Box
        sx={{
          bgcolor: 'band.bg',
          color: 'band.ink',
          mx: { xs: -1.75, md: -3.25 },
          px: { xs: 1.75, md: 3.25 },
          pt: { xs: 1.5, md: 2.25 },
          pb: 2.25,
          mb: 2.25,
          // The strip reaches the edge of a very wide window.
          boxShadow: '0 0 0 100vmax var(--mui-palette-band-bg)',
          clipPath: 'inset(0 -100vmax 0 0)',
        }}
      >
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5, mb: 2 }}>
          <Box sx={{ mr: 'auto' }}>
            <PageTitle title="Dashboard" />
            <Typography sx={{ color: 'band.soft' }}>{longDate.format(asDay(today))}</Typography>
          </Box>
          {canViewAdminData && !isPhone ? rangeChoice('Period for the charts below', true) : null}
          {canWrite && !isPhone ? (
            <Button
              startIcon={<LocalShippingOutlinedIcon />}
              onClick={() => setReceiving('any')}
              sx={{ color: 'band.ink', border: '1px solid', borderColor: 'band.soft', px: 2, '&:hover': { borderColor: 'band.ink' } }}
            >
              Receive stock
            </Button>
          ) : null}
          {canWrite && !isPhone ? (
            <Button component={RouterLink} to="/orders/new" startIcon={<AddIcon />} sx={{ bgcolor: 'common.white', color: 'band.bg', px: 2, '&:hover': { bgcolor: 'grey.200' } }}>
              New order
            </Button>
          ) : null}
        </Box>

        {isPhone && lowCount > 0 ? (
          <ButtonBase
            component={RouterLink}
            to="/inventory?status=LOW"
            sx={{ width: '100%', justifyContent: 'flex-start', textAlign: 'left', gap: 1.5, px: 1.5, py: 1.1, mb: 2, borderRadius: 1, bgcolor: 'tone.warning.wash', color: 'tone.warning.text' }}
          >
            <WarningAmberIcon aria-hidden="true" />
            <Box sx={{ mr: 'auto' }}>
              <Box component="strong" sx={{ display: 'block' }}>{needStock(lowCount)}</Box>
              <Box component="span" sx={{ fontSize: '0.8125rem' }}>{lowText}</Box>
            </Box>
            <ChevronRightIcon aria-hidden="true" />
          </ButtonBase>
        ) : null}

        {summaryQuery.isError ? (
          <Box role="alert" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
            {extractErrorMessage(summaryQuery.error)}
            <Button variant="outlined" onClick={() => summaryQuery.refetch()}>Try again</Button>
          </Box>
        ) : (
          <Figures summary={summary} withMoney={canViewAdminData} lowText={lowText} today={today} points={range === '12' ? undefined : salesQuery.data} range={range} />
        )}
      </Box>

      {isAdmin ? <SampleDataBanner /> : null}

      {isNewShop ? (
        <Panel title="Set up your shop in three steps">
          <EmptyState
            title="Nothing here yet"
            description="Add your products, receive the first stock, then take an order. Sales and shortages appear here by themselves."
            action={isAdmin ? <Button component={RouterLink} to="/products" variant="contained">Add the first product</Button> : undefined}
          />
        </Panel>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            alignItems: 'stretch',
            gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: canViewAdminData ? 'repeat(20, minmax(0, 1fr))' : 'repeat(2, minmax(0, 1fr))' },
            '& > *': { gridColumn: { lg: canViewAdminData ? 'var(--span)' : 'auto' } },
          }}
        >
          <Panel title={summary ? (lowCount > 0 ? needStock(lowCount) : 'Stock') : 'Products that need stock'} aside={<LowAside text={lowCount > 0 ? lowText : ''} more={lowCount > WATCHED} />} sx={span(11)}>
            <Loaded query={lowStockQuery} rows={5}>
              {({ content }) =>
                content.length === 0 ? (
                  <EmptyState title="Everything is in stock" description="A product appears here when it reaches its reorder level." />
                ) : (
                  <Table aria-label="Products at or below their reorder level">
                    <TableHead sx={{ display: { xs: 'none', md: 'table-header-group' } }}>
                      <TableRow>
                        <TableCell>Product</TableCell>
                        <TableCell>Level</TableCell>
                        <TableCell align="right">Left / reorder at</TableCell>
                        <TableCell><Box component="span" sx={HIDDEN}>Action</Box></TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {content.map((item) => (
                        <TableRow key={item.productId}>
                          <TableCell>
                            <Link component={RouterLink} to={`/products?product=${item.productId}`} color="inherit" underline="hover" sx={{ fontWeight: 550 }}>
                              {item.name}
                            </Link>
                          </TableCell>
                          <TableCell sx={{ width: '24%', minWidth: 84 }}>
                            <StockLevel quantity={item.quantity} reorderLevel={item.reorderLevel} />
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            {formatInteger(item.quantity)}
                            <Box component="span" sx={{ color: 'text.secondary', display: { xs: 'none', md: 'inline' } }}> / {formatInteger(item.reorderLevel)}</Box>
                          </TableCell>
                          <TableCell align="right" sx={{ pl: 0 }}>
                            {canViewAdminData ? (
                              <Button size="small" component={RouterLink} to={`/reorder-suggestions?product=${item.productId}`} aria-label={`Reorder ${item.name}`}>
                                Reorder
                              </Button>
                            ) : (
                              <Button size="small" onClick={() => setReceiving({ ...item, id: item.productId })} aria-label={`Receive ${item.name}`}>
                                Receive
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )
              }
            </Loaded>
          </Panel>

          {canViewAdminData ? (
            <>
              <SalesPanel query={salesQuery} range={range} choice={isPhone ? rangeChoice('Period of the chart', false) : null} />
              <StatusPanel counts={statusQueries.map((query) => query.data?.totalElements)} failed={statusQueries.some((query) => query.isError)} onRetry={() => statusQueries.forEach((query) => void query.refetch())} />
            </>
          ) : null}

          <Panel title={canViewAdminData ? 'Recent orders' : 'Your recent orders'} aside={<Link component={RouterLink} to="/orders">All orders</Link>} sx={span(12)}>
            <Loaded query={recentQuery} rows={6}>
              {({ content }) =>
                content.length === 0 ? (
                  <EmptyState title="No orders yet" description="New orders appear here." />
                ) : (
                  <RecentOrders orders={content} isPhone={isPhone} />
                )
              }
            </Loaded>
          </Panel>

          {canViewAdminData ? (
            <Panel title="Top products" aside={<Link component={RouterLink} to="/reports">All products</Link>} sx={span(8)}>
              <Loaded query={topQuery} rows={6}>
                {(products) =>
                  products.length === 0 ? (
                    <EmptyState title="Nothing sold in this period" description="Choose a longer period above." />
                  ) : (
                    <Table aria-label="Best-selling products, before tax">
                      <TableBody>
                        {products.map((product) => (
                          <TableRow key={product.productId}>
                            <TableCell>{product.name}</TableCell>
                            <TableCell aria-hidden="true" sx={{ width: '26%', px: 0 }}>
                              <Box sx={{ height: 8, borderRadius: 0.5, bgcolor: 'chart.bar', width: `${(product.revenue / Math.max(products[0].revenue, 1)) * 100}%` }} />
                            </TableCell>
                            <TableCell align="right">{formatRupees(product.revenue)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )
                }
              </Loaded>
            </Panel>
          ) : null}
        </Box>
      )}
      {receiving ? (
        <Suspense fallback={null}>
          <ReceiveDialog product={receiving === 'any' ? undefined : receiving} onClose={() => setReceiving(null)} />
        </Suspense>
      ) : null}
    </Box>
  );
}

const HIDDEN = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)' } as const;
const span = (columns: number) => ({ '--span': `span ${columns}` });
const bandChoice = {
  bgcolor: 'side.on',
  p: 0.4,
  '& .MuiToggleButton-root': { border: 0, color: 'band.soft', '&:hover': { color: 'band.ink' } },
  '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': { bgcolor: 'common.white', color: 'band.bg', borderRadius: 0.75 },
};

function LowAside({ text, more }: { text: string; more: boolean }) {
  return (
    <>
      <Typography variant="caption" color="text.secondary">{text}</Typography>
      {more ? <Link component={RouterLink} to="/inventory?status=LOW">Show all</Link> : null}
    </>
  );
}

/** Loading, failed or there. Each card for itself, so that one failure does not hide the others. */
function Loaded<T>({ query, rows, children }: { query: UseQueryResult<T>; rows: number; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError) return <ErrorState message={extractErrorMessage(query.error)} onRetry={() => query.refetch()} />;
  return <LoadingState variant="table" rows={rows - 1} />;
}

interface FiguresProps {
  summary?: DashboardSummaryResponse;
  withMoney: boolean;
  lowText: string;
  today: string;
  points?: SalesPoint[];
  range: SalesRange;
}

function Figures({ summary, withMoney, lowText, today, points, range }: FiguresProps) {
  const month = `1 to ${Number(today.slice(8))} ${monthName.format(asDay(today))}`;
  // For 30 days, the same weekday of last week is itself one of the columns.
  const lastWeek = range === '7' ? points?.at(-1)?.before : points?.find((point) => point.key === addDays(today, -7))?.revenue;
  const profit = (value?: number) => (withMoney && value !== undefined ? <Box component="span" sx={{ display: 'block' }}>Profit {formatRupees(value)}</Box> : null);

  const figures: [string, ReactNode, ReactNode][] = [
    [
      'Sales today',
      summary && formatRupees(summary.todaySales),
      <>
        {profit(summary?.todayProfit)}
        {withMoney && summary && lastWeek !== undefined ? (
          <Compared now={summary.todaySales} before={lastWeek} than={`all of last ${weekday.format(asDay(today))}`} />
        ) : (
          'Completed orders, tax included'
        )}
      </>,
    ],
    ['Sales this month', summary && formatRupees(summary.monthSales), <>{profit(summary?.monthProfit)}{month}, tax included</>],
    [
      'Orders today',
      summary && formatInteger(summary.ordersToday),
      summary?.pendingOrders ? (
        <Link component={RouterLink} to="/orders?status=PENDING" sx={{ color: 'inherit', textDecorationColor: 'currentColor' }}>
          {formatInteger(summary.pendingOrders)} pending {summary.pendingOrders === 1 ? 'order' : 'orders'}
        </Link>
      ) : (
        'No order waits'
      ),
    ],
    withMoney
      ? ['Stock value at cost', summary && formatRupees(summary.totalInventoryValue), 'What the stock has cost you']
      : ['Products to restock', summary && formatInteger(summary.lowStockCount + summary.outOfStockCount), lowText],
  ];

  return (
    <Box component="dl" aria-busy={!summary} sx={{ m: 0, display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: { xs: '14px 0', md: 0 } }}>
      {figures.map(([label, value, note], index) => (
        <Box
          key={label}
          sx={{
            pl: { xs: index % 2 ? 1.75 : 0, md: index ? 2.5 : 0 },
            pr: 1.5,
            borderLeft: { xs: index % 2 ? '1px solid' : 0, md: index ? '1px solid' : 0 },
            borderColor: { xs: 'band.line', md: 'band.line' },
          }}
        >
          <Box component="dt" sx={{ color: 'band.soft', fontSize: '0.906rem' }}>{label}</Box>
          <Box component="dd" sx={{ m: 0 }}>
            <Box component="span" sx={{ display: 'block', fontSize: { xs: '1.4rem', md: '1.75rem' }, fontWeight: 650, letterSpacing: '-0.02em', lineHeight: 1.3, fontVariantNumeric: 'tabular-nums' }}>
              {value ?? <Skeleton width={110} sx={{ bgcolor: 'band.line' }} />}
            </Box>
            <Box component="span" sx={{ display: 'block', color: 'band.soft', fontSize: '0.8125rem' }}>{summary ? note : null}</Box>
          </Box>
        </Box>
      ))}
    </Box>
  );
}

function SalesPanel({ query, range, choice }: { query: UseQueryResult<SalesPoint[]>; range: SalesRange; choice: ReactNode }) {
  const [asTable, setAsTable] = useState(false);
  const words = RANGE_WORDS[range];
  const sum = (points: SalesPoint[], key: 'revenue' | 'before') => points.reduce((total, point) => total + point[key], 0);
  return (
    <Panel
      title="Sales"
      sx={span(9)}
      aside={
        <Button size="small" startIcon={<TableChartOutlinedIcon />} aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>
          {asTable ? 'Show chart' : 'Show table'}
        </Button>
      }
    >
      <Box sx={{ px: 2, pb: 2 }}>
        {choice ? <Box sx={{ mb: 1.5 }}>{choice}</Box> : null}
        <Loaded query={query} rows={5}>
          {(points) => (
            <>
              <Typography sx={{ mb: 2, color: 'text.secondary' }}>
                <Box component="strong" sx={{ color: 'text.primary' }}>{formatRupees(sum(points, 'revenue'))}</Box> in this period.{' '}
                <Compared now={sum(points, 'revenue')} before={sum(points, 'before')} than={words.before} />
              </Typography>
              <SalesChart points={points} markLabel={words.mark} asTable={asTable} />
            </>
          )}
        </Loaded>
      </Box>
    </Panel>
  );
}

function StatusPanel({ counts, failed, onRetry }: { counts: (number | undefined)[]; failed: boolean; onRetry: () => void }) {
  const known = counts.every((count) => count !== undefined);
  const total = counts.reduce<number>((sum, count) => sum + (count ?? 0), 0);
  return (
    <Box component="section" aria-label="Orders by status" sx={{ '--span': 'span 20' }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 24px', px: 2, py: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: '8px', bgcolor: 'background.paper' }}>
        <Typography component="h2" variant="subtitle1">
          {known ? `${formatInteger(total)} ${total === 1 ? 'order' : 'orders'} by status` : 'Orders by status'}
        </Typography>
        {failed ? (
          <Box role="alert" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            The numbers did not load. <Button size="small" onClick={onRetry}>Try again</Button>
          </Box>
        ) : (
          <>
            <Box aria-hidden="true" sx={{ flex: '1 1 200px', display: 'flex', gap: '2px', height: 12, borderRadius: 0.5, overflow: 'hidden', bgcolor: total ? undefined : 'chart.track' }}>
              {STATUSES.map(([status, , color], index) => (counts[index] ? <Box key={status} sx={{ flex: `${counts[index]} 0 6px`, bgcolor: color }} /> : null))}
            </Box>
            <Box component="ul" sx={{ display: 'flex', flexWrap: 'wrap', gap: '4px 20px', listStyle: 'none', m: 0, p: 0 }}>
              {STATUSES.map(([status, label, color], index) => (
                <Box component="li" key={status} sx={{ display: 'flex', alignItems: 'center', gap: 0.9 }}>
                  <Box aria-hidden="true" sx={{ width: 10, height: 10, borderRadius: 0.35, bgcolor: color }} />
                  {label}
                  <b>{counts[index] === undefined ? '…' : formatInteger(counts[index])}</b>
                </Box>
              ))}
            </Box>
          </>
        )}
      </Box>
    </Box>
  );
}

type RecentOrder = Awaited<ReturnType<typeof ordersApi.list>>['content'][number];

function RecentOrders({ orders, isPhone }: { orders: RecentOrder[]; isPhone: boolean }) {
  const navigate = useNavigate();
  const link = (order: RecentOrder) => (
    <Link component={RouterLink} to={`/orders/${order.id}`} color="inherit" underline="hover" sx={{ fontWeight: 550, whiteSpace: 'nowrap' }}>
      {order.orderNumber}
    </Link>
  );
  return (
    <Table aria-label="Recent orders">
      <TableHead sx={isPhone ? HIDDEN : undefined}>
        <TableRow>
          <TableCell>Order</TableCell>
          {isPhone ? null : <TableCell>Time</TableCell>}
          {isPhone ? null : <TableCell>Customer</TableCell>}
          {isPhone ? null : <TableCell>Status</TableCell>}
          <TableCell align="right">Total</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {orders.map((order) => (
          <TableRow
            key={order.id}
            hover
            onClick={(event) => {
              if (!(event.target as HTMLElement).closest('a')) navigate(`/orders/${order.id}`);
            }}
            sx={{ cursor: 'pointer' }}
          >
            {isPhone ? (
              <>
                <TableCell>
                  <Box>{order.customerName ?? 'Walk-in customer'}</Box>
                  {link(order)}
                </TableCell>
                <TableCell align="right">
                  <Box sx={{ mb: 0.5 }}>{formatCurrency(order.total)}</Box>
                  <StatusLabel status={order.status} />
                </TableCell>
              </>
            ) : (
              <>
                <TableCell>{link(order)}</TableCell>
                <TableCell sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>{formatWhen(order.createdAt)}</TableCell>
                <TableCell>{order.customerName ?? 'Walk-in customer'}</TableCell>
                <TableCell><StatusLabel status={order.status} /></TableCell>
                <TableCell align="right">{formatCurrency(order.total)}</TableCell>
              </>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
