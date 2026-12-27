/** All money in the app is Indian rupees, grouped the Indian way (₹1,23,456.00). */
export const CURRENCY_CODE = 'INR';
const NUMBER_LOCALE = 'en-IN';

/** The store's calendar. Must match the backend's BUSINESS_TIME_ZONE. */
export const BUSINESS_TIME_ZONE = import.meta.env.VITE_BUSINESS_TIME_ZONE || 'Asia/Kolkata';

const businessDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: BUSINESS_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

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

const dateTimeFormatter = new Intl.DateTimeFormat(NUMBER_LOCALE, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const timeFormatter = new Intl.DateTimeFormat(NUMBER_LOCALE, { timeStyle: 'short' });

const dateFormatter = new Intl.DateTimeFormat(NUMBER_LOCALE, {
  dateStyle: 'medium',
});

export function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return '—';
  }
  return currencyFormatter.format(value);
}

/** Whole rupees, for figures where the paise only make reading harder. */
export function formatRupees(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${value < 0 ? '-' : ''}₹${integerFormatter.format(Math.abs(value))}`;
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

/** "Today, 4:42 pm" for the last two days, else the date and time. */
export function formatWhen(value: string): string {
  const date = new Date(value);
  const now = new Date();
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 || days === 1 ? `${days ? 'Yesterday' : 'Today'}, ${timeFormatter.format(date)}` : formatDateTime(value);
}

export function formatRoleLabel(role: string | undefined): string {
  if (!role) {
    return 'User';
  }
  return role.replace(/^ROLE_/, '');
}

/** A business date (YYYY-MM-DD) counted back from today at the store, wherever the visitor is. */
export function daysAgoDateParam(days: number): string {
  const parts = businessDateFormatter.formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  // UTC is used only as a plain calendar here, so daylight saving cannot skip or repeat a day.
  return new Date(Date.UTC(part('year'), part('month') - 1, part('day') - days)).toISOString().slice(0, 10);
}

/** Date filters carry no zone. The API reads them as business time. */
export function toStartOfDayIso(dateStr: string): string | undefined {
  return dateStr ? `${dateStr}T00:00:00` : undefined;
}

export function toEndOfDayIso(dateStr: string): string | undefined {
  return dateStr ? `${dateStr}T23:59:59.999999` : undefined;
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
