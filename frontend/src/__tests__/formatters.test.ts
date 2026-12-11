import { describe, expect, it } from 'vitest';
import { formatCurrency, formatCurrencyCompact, formatInteger, formatLocalDate } from '../utils/formatters';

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
