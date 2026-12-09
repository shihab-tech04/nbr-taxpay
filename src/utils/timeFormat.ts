import type { Language } from '../types/tax';

const DEFAULT_TIME_ZONE = 'Asia/Dhaka';
const ISO_DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s]|$)/;

function localeForLanguage(language: Language): string {
  return language === 'bn' ? 'bn-BD' : 'en-GB';
}

function normalizeEnglishMeridiem(formatted: string, language: Language): string {
  if (language !== 'en') return formatted;
  return formatted.replace(/\b([ap])\.?m\.?\b/gi, (_, prefix: string) => `${prefix.toUpperCase()}M`);
}

function hasValidIsoCalendarPrefix(raw: string): boolean {
  const match = ISO_DATE_PREFIX.exec(raw.trim());
  if (!match) return true;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    Number.isFinite(check.getTime()) &&
    check.getUTCFullYear() === year &&
    check.getUTCMonth() + 1 === month &&
    check.getUTCDate() === day
  );
}

export function parseDateOnly(raw: string): Date | null {
  const trimmed = raw.trim();
  const match = ISO_DATE_ONLY.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    !Number.isFinite(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() + 1 !== month ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export interface TimeFormatOptions {
  timeZone?: string;
  fallback?: string;
  day?: 'numeric' | '2-digit';
}

export function formatUiDateOnly(
  value: string | number | Date | null | undefined,
  language: Language,
  options?: TimeFormatOptions,
): string {
  const fallback = options?.fallback ?? '—';
  if (value === null || value === undefined || value === '') return fallback;

  let isDateOnlyString = false;
  let date: Date | null = null;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return fallback;
    if (ISO_DATE_ONLY.test(trimmed)) {
      isDateOnlyString = true;
      date = parseDateOnly(trimmed);
    } else {
      if (!hasValidIsoCalendarPrefix(trimmed)) return fallback;
      date = new Date(trimmed);
    }
  } else if (value instanceof Date) {
    date = value;
  } else {
    date = new Date(value);
  }

  if (!date || !Number.isFinite(date.getTime())) return fallback;

  return new Intl.DateTimeFormat(localeForLanguage(language), {
    day: options?.day ?? 'numeric',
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

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return fallback;
    if (ISO_DATE_ONLY.test(trimmed)) {
      return formatUiDateOnly(trimmed, language, options);
    }
    if (!hasValidIsoCalendarPrefix(trimmed)) return fallback;
  }

  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return fallback;

  const formatted = new Intl.DateTimeFormat(localeForLanguage(language), {
    dateStyle: 'medium',
    timeStyle: 'short',
    hour12: true,
    timeZone: options?.timeZone ?? DEFAULT_TIME_ZONE,
  }).format(date);
  return normalizeEnglishMeridiem(formatted, language);
}

export function formatUiTimeOnly(
  value: string | number | Date | null | undefined,
  language: Language,
  options?: TimeFormatOptions,
): string {
  const fallback = options?.fallback ?? '—';
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed || ISO_DATE_ONLY.test(trimmed) || !hasValidIsoCalendarPrefix(trimmed)) {
      return fallback;
    }
  }

  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return fallback;

  const formatted = new Intl.DateTimeFormat(localeForLanguage(language), {
    timeStyle: 'short',
    hour12: true,
    timeZone: options?.timeZone ?? DEFAULT_TIME_ZONE,
  }).format(date);
  return normalizeEnglishMeridiem(formatted, language);
}
