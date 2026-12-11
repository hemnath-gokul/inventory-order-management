/** All money in the app is Indian rupees, grouped the Indian way (₹1,23,456.00). */
export const CURRENCY_CODE = 'INR';
const NUMBER_LOCALE = 'en-IN';

const currencyFormatter = new Intl.NumberFormat(NUMBER_LOCALE, {
  style: 'currency',
  currency: CURRENCY_CODE,
  minimumFractionDigits: 2,
});

const compactCurrencyFormatter = new Intl.NumberFormat(NUMBER_LOCALE, {
  style: 'currency',
  currency: CURRENCY_CODE,
  notation: 'compact',
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

const integerFormatter = new Intl.NumberFormat(NUMBER_LOCALE, {
  maximumFractionDigits: 0,
});

const dateTimeFormatter = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
});

export function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return '—';
  }
  return currencyFormatter.format(value);
}

/** Short rupee amounts for chart axes, e.g. ₹950, ₹12K, ₹1.2L, ₹3.4Cr. */
export function formatCurrencyCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }
  return compactCurrencyFormatter.format(value);
}

export function formatInteger(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return '—';
  }
  return integerFormatter.format(value);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return dateTimeFormatter.format(date);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return dateFormatter.format(date);
}

export function formatRoleLabel(role: string | undefined): string {
  if (!role) {
    return 'User';
  }
  return role.replace(/^ROLE_/, '');
}

export function formatLocalDateParam(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function daysAgoDateParam(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return formatLocalDateParam(d);
}

export function toStartOfDayIso(dateStr: string): string | undefined {
  return dateStr ? `${dateStr}T00:00:00` : undefined;
}

export function toEndOfDayIso(dateStr: string): string | undefined {
  return dateStr ? `${dateStr}T23:59:59` : undefined;
}

/** Formats a date-only value (YYYY-MM-DD) in local time, avoiding the UTC shift of `new Date('YYYY-MM-DD')`. */
export function formatLocalDate(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return formatDate(value);
  }
  return dateFormatter.format(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}
