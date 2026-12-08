import type { Language } from '../types/tax';

const DEFAULT_TIME_ZONE = 'Asia/Dhaka';
const ISO_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function localeForLanguage(language: Language): string {
  return language === 'bn' ? 'bn-BD' : 'en-GB';
}

export interface TimeFormatOptions {
  timeZone?: string;
  fallback?: string;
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

  return new Intl.DateTimeFormat(localeForLanguage(language), {
    dateStyle: 'medium',
    timeStyle: 'short',
    hour12: true,
    timeZone: options?.timeZone ?? DEFAULT_TIME_ZONE,
  }).format(date);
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

  return new Intl.DateTimeFormat(localeForLanguage(language), {
    timeStyle: 'short',
    hour12: true,
    timeZone: options?.timeZone ?? DEFAULT_TIME_ZONE,
  }).format(date);
}
