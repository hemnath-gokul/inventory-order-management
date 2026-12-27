import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SalesChart } from '../components/SalesChart';
import type { SalesReportRowResponse } from '../api/types';
import { axisSteps, compareWords, periodsBetween, salesPoints, salesRequests } from '../utils/salesPeriods';

const row = (period: string, revenue: number) => ({ period, revenue, orderCount: 2 }) as SalesReportRowResponse;

describe('salesRequests', () => {
  it('asks once for both periods in days', () => {
    expect(salesRequests('7', '2027-01-03')).toEqual({ groupBy: 'DAY', parts: [{ from: '2026-12-21', to: '2027-01-03' }] });
    expect(salesRequests('30', '2026-12-27').parts).toEqual([{ from: '2026-10-29', to: '2026-12-27' }]);
  });

  it('asks twice for 12 months, and each time for less than the 366 days that the server allows', () => {
    const { groupBy, parts } = salesRequests('12', '2028-02-29');
    expect(groupBy).toBe('MONTH');
    expect(parts).toEqual([
      { from: '2027-03-01', to: '2028-02-29' },
      { from: '2026-03-01', to: '2027-02-28' },
    ]);
  });
});

describe('salesPoints', () => {
  it('adds days without a sale, and puts the same day of the week before next to each', () => {
    const points = salesPoints('7', '2027-01-03', [row('2026-12-28', 50), row('2027-01-03', 200), row('2026-12-27', 90)]);
    expect(points.map((p) => p.key)).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
    ]);
    expect(points.at(-1)).toMatchObject({ label: 'Sun 3 Jan', short: 'Sun', revenue: 200, before: 90, orders: 2 });
    expect(points[1]).toMatchObject({ revenue: 0, before: 0 });
  });

  it('counts months across the year', () => {
    const points = salesPoints('12', '2027-01-31', [row('2026-02', 10), row('2027-01', 30), row('2026-01', 20)]);
    expect(points).toHaveLength(12);
    expect(points[0]).toMatchObject({ key: '2026-02', revenue: 10 });
    expect(points.at(-1)).toMatchObject({ label: 'January 2027', revenue: 30, before: 20 });
  });
});

describe('periodsBetween', () => {
  it('names weeks like the server, also around New Year', () => {
    // 1 January 2027 is a Friday, so its week still belongs to 2026.
    expect(periodsBetween('2026-12-24', '2027-01-04', 'WEEK').map((p) => [p.key, p.label])).toEqual([
      ['2026-W52', 'Week of 21 Dec'], ['2026-W53', 'Week of 28 Dec'], ['2027-W01', 'Week of 4 Jan'],
    ]);
    expect(periodsBetween('2024-12-30', '2024-12-30', 'WEEK')[0].key).toBe('2025-W01');
  });

  it('has every day and month once', () => {
    expect(periodsBetween('2028-02-28', '2028-03-01', 'DAY').map((p) => p.label)).toEqual(['Mon 28 Feb', 'Tue 29 Feb', 'Wed 1 Mar']);
    expect(periodsBetween('2026-11-30', '2027-01-01', 'MONTH').map((p) => p.key)).toEqual(['2026-11', '2026-12', '2027-01']);
  });
});

describe('words and axis', () => {
  it.each([
    [107, 100, 'up', '7% more than last week'],
    [90, 100, 'down', '10% less than last week'],
    [100, 100, 'same', 'The same as last week'],
    [100.01, 100, 'same', 'The same as last week'],
    [50, 0, 'same', 'No sales in last week'],
  ])('%d against %d', (now, before, direction, text) => {
    expect(compareWords(now, before, 'last week')).toEqual({ direction, text });
  });

  it.each([0, 0.5, 3, 7, 999, 13_400, 98_765_432])('at most five round lines up to %d', (largest) => {
    const steps = axisSteps(largest);
    expect(steps.length).toBeLessThanOrEqual(5);
    if (largest > 0) {
      expect(steps.at(-1)).toBeGreaterThanOrEqual(largest);
      expect(steps.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('SalesChart', () => {
  const points = salesPoints('7', '2027-01-03', [row('2027-01-03', 200), row('2027-01-02', 80)]);

  it('reads the columns with the arrow keys', () => {
    render(<SalesChart points={points} markLabel="Same day a week earlier" />);
    const chart = screen.getByRole('group', { name: /Sales chart/ });
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(screen.getByText(/^Sun 3 Jan: sales ₹200.00, 2 orders/)).toBeInTheDocument();
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(screen.getByText(/^Sat 2 Jan: sales ₹80.00/)).toBeInTheDocument();
  });

  it('draws a period without any sale', () => {
    render(<SalesChart points={salesPoints('7', '2027-01-03', [])} markLabel="Before" />);
    expect(screen.getAllByTestId('sales-column')).toHaveLength(7);
  });
});
