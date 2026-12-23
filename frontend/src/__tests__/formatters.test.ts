import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  daysAgoDateParam,
  formatCurrency,
  formatCurrencyCompact,
  formatInteger,
  formatLocalDate,
  toEndOfDayIso,
  toStartOfDayIso,
} from '../utils/formatters';

describe('business dates', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['just before midnight in India', '2026-12-22T18:29:59.999Z', '2026-12-22'],
    ['midnight in India', '2026-12-22T18:30:00.000Z', '2026-12-23'],
    ['month end', '2026-11-30T18:30:00.000Z', '2026-12-01'],
    ['year end', '2026-12-31T18:30:00.000Z', '2027-01-01'],
  ])('uses the store date: %s', (_name, now, expected) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });
    expect(daysAgoDateParam(0)).toBe(expected);
  });

  it('counts back across months, years and leap days', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T18:30:00.000Z') });
    expect(daysAgoDateParam(1)).toBe('2026-12-31');
    expect(daysAgoDateParam(29)).toBe('2026-12-03');
    vi.setSystemTime(new Date('2028-03-01T06:00:00.000Z'));
    expect(daysAgoDateParam(1)).toBe('2028-02-29');
  });

  it('covers the whole day in date filters', () => {
    expect(toStartOfDayIso('2026-12-23')).toBe('2026-12-23T00:00:00');
    expect(toEndOfDayIso('2026-12-23')).toBe('2026-12-23T23:59:59.999999');
    expect(toStartOfDayIso('')).toBeUndefined();
    expect(toEndOfDayIso('')).toBeUndefined();
  });
});

describe('formatLocalDate', () => {
  it('formats a date-only value without shifting the day', () => {
    expect(formatLocalDate('2026-12-20')).toBe('Dec 20, 2026');
    expect(formatLocalDate('2026-01-01')).toBe('Jan 1, 2026');
  });

  it('returns a dash for empty values', () => {
    expect(formatLocalDate(null)).toBe('—');
    expect(formatLocalDate('')).toBe('—');
  });
});

describe('formatCurrency', () => {
  it('formats amounts as Indian rupees with lakh/crore grouping', () => {
    expect(formatCurrency(0)).toBe('₹0.00');
    expect(formatCurrency(1050)).toBe('₹1,050.00');
    expect(formatCurrency(123456.5)).toBe('₹1,23,456.50');
    expect(formatCurrency(12345678)).toBe('₹1,23,45,678.00');
    expect(formatCurrency(null)).toBe('—');
  });

  it('formats chart axis amounts compactly', () => {
    expect(formatCurrencyCompact(950)).toBe('₹950');
    expect(formatCurrencyCompact(12000)).toBe('₹12K');
    expect(formatCurrencyCompact(120000)).toBe('₹1.2L');
    expect(formatCurrencyCompact(34000000)).toBe('₹3.4Cr');
  });

  it('groups plain counts the Indian way', () => {
    expect(formatInteger(150000)).toBe('1,50,000');
  });
});
