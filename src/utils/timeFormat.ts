import type { Language } from '../types/tax';

const DEFAULT_TIME_ZONE = 'Asia/Dhaka';
const ISO_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function localeForLanguage(language: Language): string {
  return language === 'bn' ? 'bn-BD' : 'en-GB';
}

/** Preserve localized punctuation and digits; only the English day period is uppercase. */
function formatClock(date: Date, language: Language, options: Intl.DateTimeFormatOptions): string {
  const formatted = new Intl.DateTimeFormat(localeForLanguage(language), options).format(date);
  return language === 'en' ? formatted.replace(/\b(?:am|pm)\b/gi, period => period.toUpperCase()) : formatted;
}

export interface TimeFormatOptions {
  timeZone?: string;
  fallback?: string;
  /** Retain numeric calendar date and seconds for existing notice/export displays. */
  numericDateWithSeconds?: boolean;
}

export function formatUiDateOnly(
  value: string | number | Date | null | undefined,
  language: Language,
  options?: TimeFormatOptions,
): string {
  const fallback = options?.fallback ?? '—';
  if (value === null || value === undefined || value === '') return fallback;

  const isDateOnlyString = typeof value === 'string' && ISO_DATE_ONLY.test(value.trim());
  const date = isDateOnlyString
    ? new Date(`${value.trim()}T00:00:00Z`)
    : value instanceof Date
      ? value
      : new Date(value);

  if (!Number.isFinite(date.getTime())) return fallback;
  if (isDateOnlyString && date.toISOString().slice(0, 10) !== String(value).trim()) return fallback;

  return new Intl.DateTimeFormat(localeForLanguage(language), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: isDateOnlyString ? 'UTC' : (options?.timeZone ?? DEFAULT_TIME_ZONE),
  }).format(date);
}

export function formatUiDateTime(
  value: string | number | Date | null | undefined,
  language: Language,
  options?: TimeFormatOptions,
): string {
  const fallback = options?.fallback ?? '—';
  if (value === null || value === undefined || value === '') return fallback;

  if (typeof value === 'string' && ISO_DATE_ONLY.test(value.trim())) {
    return formatUiDateOnly(value, language, options);
  }

  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return fallback;

  return formatClock(date, language, {
    ...(options?.numericDateWithSeconds
      ? { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' } as const
      : { dateStyle: 'medium', timeStyle: 'short' } as const),
    hour12: true,
    timeZone: options?.timeZone ?? DEFAULT_TIME_ZONE,
  });
}

export function formatUiTimeOnly(
  value: string | number | Date | null | undefined,
  language: Language,
  options?: TimeFormatOptions,
): string {
  const fallback = options?.fallback ?? '—';
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string' && ISO_DATE_ONLY.test(value.trim())) return fallback;

  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return fallback;

  return formatClock(date, language, {
    timeStyle: 'short',
    hour12: true,
    timeZone: options?.timeZone ?? DEFAULT_TIME_ZONE,
  });
}
