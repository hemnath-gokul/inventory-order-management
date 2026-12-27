import type { SalesGroupBy } from '../api/types';
import { daysAgoDateParam } from '../utils/formatters';
import { addDays, salesRequests, type SalesRange } from '../utils/salesPeriods';
import { useListParams } from './useListParams';

const NAMES = ['range', 'from', 'to', 'group', 'top'] as const;
const GROUPS: readonly string[] = ['DAY', 'WEEK', 'MONTH'];
const TOPS = [5, 10, 20, 50];
/** The server answers for one year at most. */
const MOST_DAYS = 366;

function problemOf(from: string, to: string) {
  if (!from || !to) return 'Choose both dates.';
  if (from > to) return 'The first date is after the last date.';
  return addDays(from, MOST_DAYS) < to ? 'Choose 366 days at most.' : null;
}

/** The period of the sales reports, kept in the address. Without a choice, the last 30 days. */
export function useReportPeriod() {
  const { filters, setFilters } = useListParams(NAMES, { sortField: '', sortDirection: 'asc' });
  const today = daysAgoDateParam(0);
  const isCustom = Boolean(filters.from || filters.to);
  const range: SalesRange = filters.range === '7' || filters.range === '12' ? filters.range : '30';
  const ready = salesRequests(range, today);
  const from = isCustom ? filters.from : range === '12' ? ready.parts[0].from : addDays(today, 1 - Number(range));
  const to = isCustom ? filters.to : today;

  const problem = problemOf(from, to);
  const usual: SalesGroupBy = !isCustom ? ready.groupBy : problem || addDays(from, 62) > to ? 'DAY' : addDays(from, 200) > to ? 'WEEK' : 'MONTH';
  const groupBy = GROUPS.includes(filters.group) ? (filters.group as SalesGroupBy) : usual;

  return {
    range,
    isCustom,
    today,
    from,
    to,
    groupBy,
    problem,
    top: TOPS.includes(Number(filters.top)) ? Number(filters.top) : 10,
    /** The period before is known, so it can be compared. */
    compares: !isCustom && groupBy === ready.groupBy,
    setRange: (next: SalesRange) => setFilters({ range: next, from: '', to: '', group: '' }),
    setDate: (name: 'from' | 'to', value: string) => setFilters({ from, to, [name]: value }),
    setGroupBy: (next: SalesGroupBy) => setFilters({ group: next }),
    setTop: (next: number) => setFilters({ top: String(next) }),
  };
}

export type ReportPeriod = ReturnType<typeof useReportPeriod>;
