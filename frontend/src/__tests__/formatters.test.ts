import { describe, expect, it } from 'vitest';
import { formatLocalDate } from '../utils/formatters';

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
