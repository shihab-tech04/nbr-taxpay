export const MAX_CHALLAN_REMARKS_CHARACTERS = 4000;

/**
 * Match PostgreSQL char_length() for valid Unicode text. HTML maxlength counts
 * UTF-16 code units, which would halve the supported limit for non-BMP text.
 */
export function limitChallanRemarks(value: string): string {
  return Array.from(value).slice(0, MAX_CHALLAN_REMARKS_CHARACTERS).join('');
}

/** M-03: new/edit payment input validation, separate from the legacy transport cap.
 * Never use this rule to truncate, hide or mutate recovered historical data. */
export const MAX_PAYMENT_REMARKS_CHARACTERS = 450;
export const paymentRemarksLength = (value: string): number => Array.from(value).length;
export const isPaymentRemarksValid = (value: string): boolean =>
  paymentRemarksLength(value) <= MAX_PAYMENT_REMARKS_CHARACTERS &&
  new TextEncoder().encode(value).length <= 16000;
export const paymentRemarksLimitMessage = (language: 'en'|'bn'): string =>
  language === 'bn' ? 'সর্বোচ্চ ৪৫০ অক্ষর' : 'Maximum 450 characters';
