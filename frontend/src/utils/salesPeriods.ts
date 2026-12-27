import type { SalesGroupBy, SalesReportRowResponse } from '../api/types';

export type SalesRange = '7' | '30' | '12';

export const SALES_RANGES = [
  ['7', '7 days'],
  ['30', '30 days'],
  ['12', '12 months'],
] as const;

export const RANGE_WORDS: Record<SalesRange, { before: string; mark: string }> = {
  '7': { before: 'the 7 days before', mark: 'Same day a week earlier' },
  '30': { before: 'the 30 days before', mark: 'Same day, 30 days earlier' },
  '12': { before: 'the same time a year before', mark: 'Same month a year earlier' },
};

/** One column of the chart, with the same day or month of the period before. */
export interface SalesPoint {
  key: string;
  label: string;
  short: string;
  revenue: number;
  orders: number;
  /** Left out when there is no period to compare with. */
  before?: number;
}

interface Part {
  from: string;
  to: string;
}

/** Plain calendar days, counted in UTC, so that daylight saving cannot skip or repeat one. */
export function addDays(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

function addMonths(month: string, months: number): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + months, 1)).toISOString().slice(0, 7);
}

/** The same date a year earlier. 29 February becomes the 28th. */
function yearBefore(date: string): string {
  const year = Number(date.slice(0, 4)) - 1;
  return date.endsWith('02-29') ? `${year}-02-28` : year + date.slice(4);
}

/**
 * What to ask the server for. Days need one request for both periods. Twelve months need two, because the
 * server answers for one year at most.
 */
export function salesRequests(range: SalesRange, today: string): { groupBy: SalesGroupBy; parts: Part[] } {
  if (range === '12') {
    const from = `${addMonths(today.slice(0, 7), -11)}-01`;
    return {
      groupBy: 'MONTH',
      parts: [
        { from, to: today },
        { from: yearBefore(from), to: yearBefore(today) },
      ],
    };
  }
  return { groupBy: 'DAY', parts: [{ from: addDays(today, 1 - 2 * Number(range)), to: today }] };
}

const part = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' });
  return (date: string) => format.format(new Date(`${date}T00:00:00Z`));
};
const weekday = part({ weekday: 'short' });
const dayMonth = part({ day: 'numeric', month: 'short' });
const month = part({ month: 'short' });
const monthYear = part({ month: 'long', year: 'numeric' });

/** All columns of the period. The server leaves out days without a sale, so they are added with 0. */
export function salesPoints(range: SalesRange, today: string, rows: SalesReportRowResponse[]): SalesPoint[] {
  const byPeriod = new Map(rows.map((row) => [row.period, row]));
  const count = Number(range);
  return Array.from({ length: count }, (_, index) => {
    const back = index - count + 1;
    const key = range === '12' ? addMonths(today.slice(0, 7), back) : addDays(today, back);
    const earlier = range === '12' ? addMonths(key, -12) : addDays(key, -count);
    const row = byPeriod.get(key);
    return {
      key,
      label: range === '12' ? monthYear(`${key}-01`) : `${weekday(key)} ${dayMonth(key)}`,
      short: range === '12' ? month(`${key}-01`) : range === '7' ? weekday(key) : dayMonth(key),
      revenue: row?.revenue ?? 0,
      orders: row?.orderCount ?? 0,
      before: byPeriod.get(earlier)?.revenue ?? 0,
    };
  });
}

/** The Monday of the week of a day. */
function mondayOf(date: string): string {
  return addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
}

/** The name the server gives to a week, for example 2026-W53. A week belongs to the year of its Thursday. */
function weekKey(monday: string): string {
  const thursday = addDays(monday, 3);
  const year = thursday.slice(0, 4);
  const day = (Date.parse(`${thursday}T00:00:00Z`) - Date.parse(`${year}-01-01T00:00:00Z`)) / 86_400_000;
  return `${year}-W${String(Math.floor(day / 7) + 1).padStart(2, '0')}`;
}

/** Every day, week or month from one day to another, also those without a sale. */
export function periodsBetween(from: string, to: string, groupBy: SalesGroupBy) {
  const periods: Pick<SalesPoint, 'key' | 'label' | 'short'>[] = [];
  if (groupBy === 'DAY') {
    for (let day = from; day <= to; day = addDays(day, 1)) {
      periods.push({ key: day, label: `${weekday(day)} ${dayMonth(day)}`, short: dayMonth(day) });
    }
  } else if (groupBy === 'WEEK') {
    for (let monday = mondayOf(from); monday <= to; monday = addDays(monday, 7)) {
      periods.push({ key: weekKey(monday), label: `Week of ${dayMonth(monday)}`, short: dayMonth(monday) });
    }
  } else {
    for (let key = from.slice(0, 7); key <= to.slice(0, 7); key = addMonths(key, 1)) {
      periods.push({ key, label: monthYear(`${key}-01`), short: month(`${key}-01`) });
    }
  }
  return periods;
}

/** Compares two amounts in words. Nothing to compare with gives no percentage. */
export function compareWords(now: number, before: number, than: string): { direction: 'up' | 'down' | 'same'; text: string } {
  if (before <= 0) return { direction: 'same', text: `No sales in ${than}` };
  const percent = Math.round(((now - before) / before) * 1000) / 10;
  if (percent === 0) return { direction: 'same', text: `The same as ${than}` };
  return {
    direction: percent > 0 ? 'up' : 'down',
    text: `${Math.abs(percent).toLocaleString('en-IN')}% ${percent > 0 ? 'more' : 'less'} than ${than}`,
  };
}

/** Round steps for at most five lines, for example 0, 5000, 10000. */
export function axisSteps(largest: number): number[] {
  if (largest <= 0) return [];
  const power = 10 ** Math.floor(Math.log10(largest / 4));
  const step = [1, 2, 5, 10].map((n) => n * power).find((s) => largest / s <= 4)!;
  return Array.from({ length: Math.ceil(largest / step) }, (_, index) => (index + 1) * step);
}
