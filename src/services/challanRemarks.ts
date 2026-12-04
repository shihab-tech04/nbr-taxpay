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
export const MAX_PAYMENT_REMARKS_UTF8_BYTES = 16000;

const utf8Encoder = new TextEncoder();

export const paymentRemarksLength = (value: string): number => Array.from(value).length;

export const paymentRemarksUtf8Bytes = (value: string): number =>
  utf8Encoder.encode(value).length;

export const isPaymentRemarksValid = (value: string): boolean =>
  paymentRemarksLength(value) <= MAX_PAYMENT_REMARKS_CHARACTERS &&
  paymentRemarksUtf8Bytes(value) <= MAX_PAYMENT_REMARKS_UTF8_BYTES;

export const paymentRemarksLimitMessage = (language: 'en' | 'bn'): string =>
  language === 'bn' ? 'সর্বোচ্চ ৪৫০ অক্ষর' : 'Maximum 450 characters';

export const paymentRemarksLabel = (language: 'en' | 'bn'): string =>
  language === 'bn'
    ? 'পেমেন্টের মন্তব্য / ইনভয়েস রেফারেন্স'
    : 'Payment remarks / Invoice reference';

export const paymentRemarksOptionalLabel = (language: 'en' | 'bn'): string =>
  language === 'bn' ? '(ঐচ্ছিক)' : '(Optional)';

export const paymentRemarksCounter = (value: string, language: 'en' | 'bn'): string => {
  const formatter = new Intl.NumberFormat(language === 'bn' ? 'bn-BD' : 'en-US', {
    useGrouping: false,
  });
  return `${formatter.format(paymentRemarksLength(value))}/${formatter.format(MAX_PAYMENT_REMARKS_CHARACTERS)}`;
};

/**
 * Clamp a string to at most MAX_PAYMENT_REMARKS_CHARACTERS Unicode code points
 * and MAX_PAYMENT_REMARKS_UTF8_BYTES UTF-8 bytes without splitting surrogate pairs.
 */
export function clampPaymentRemarksToLimit(value: string): string {
  const points = Array.from(value);
  const capped = points.length > MAX_PAYMENT_REMARKS_CHARACTERS
    ? points.slice(0, MAX_PAYMENT_REMARKS_CHARACTERS)
    : points;
  let result = capped.join('');
  if (paymentRemarksUtf8Bytes(result) <= MAX_PAYMENT_REMARKS_UTF8_BYTES) {
    return result;
  }
  let end = capped.length;
  while (end > 0 && paymentRemarksUtf8Bytes(result) > MAX_PAYMENT_REMARKS_UTF8_BYTES) {
    end -= 1;
    result = capped.slice(0, end).join('');
  }
  return result;
}

export interface PaymentRemarksInputResult {
  value: string;
  prevented: boolean;
  /** Suggested UTF-16 caret offset after clamping an insertion or paste. */
  caretCodeUnits?: number;
}

/**
 * Enforce the 450-Unicode-character and 16,000-byte limits during new/edit input
 * (typing, pasting, and selection replacement) without corrupting Unicode code points
 * and without auto-truncating already-over-limit recovered historical remarks.
 */
export function applyPaymentRemarksInput(
  previousValue: string,
  nextValue: string,
): PaymentRemarksInputResult {
  if (nextValue === previousValue) {
    return { value: nextValue, prevented: false };
  }
  if (isPaymentRemarksValid(nextValue)) {
    return { value: nextValue, prevented: false };
  }

  const prevPoints = Array.from(previousValue);
  const nextPoints = Array.from(nextValue);

  // Historical / recovered over-limit text: never auto-truncate. Allow users to
  // shorten it (deletion or replacement that strictly reduces length/bytes), while
  // blocking additions that keep or grow an over-limit string.
  const prevWasOverLimit = !isPaymentRemarksValid(previousValue);
  if (prevWasOverLimit) {
    const prevBytes = paymentRemarksUtf8Bytes(previousValue);
    const nextBytes = paymentRemarksUtf8Bytes(nextValue);
    if (nextPoints.length < prevPoints.length && nextBytes <= prevBytes) {
      return { value: nextValue, prevented: false };
    }
    return { value: previousValue, prevented: true };
  }

  // Find unchanged prefix and suffix in Unicode code points so selection
  // replacement and mid-string pastes preserve surrounding text cleanly.
  let prefix = 0;
  const minLen = Math.min(prevPoints.length, nextPoints.length);
  while (prefix < minLen && prevPoints[prefix] === nextPoints[prefix]) {
    prefix += 1;
  }

  let suffix = 0;
  const maxSuffix = minLen - prefix;
  while (
    suffix < maxSuffix &&
    prevPoints[prevPoints.length - 1 - suffix] === nextPoints[nextPoints.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const keptPrefix = nextPoints.slice(0, prefix);
  const inserted = nextPoints.slice(prefix, nextPoints.length - suffix);
  const keptSuffix = suffix > 0 ? nextPoints.slice(nextPoints.length - suffix) : [];

  const availableChars = Math.max(0, MAX_PAYMENT_REMARKS_CHARACTERS - keptPrefix.length - keptSuffix.length);
  const prefixText = keptPrefix.join('');
  const suffixText = keptSuffix.join('');
  const baseBytes = paymentRemarksUtf8Bytes(prefixText) + paymentRemarksUtf8Bytes(suffixText);
  const availableBytes = Math.max(0, MAX_PAYMENT_REMARKS_UTF8_BYTES - baseBytes);

  const acceptedInserted: string[] = [];
  let usedBytes = 0;
  for (const cp of inserted) {
    if (acceptedInserted.length >= availableChars) break;
    const cpBytes = paymentRemarksUtf8Bytes(cp);
    if (usedBytes + cpBytes > availableBytes) break;
    acceptedInserted.push(cp);
    usedBytes += cpBytes;
  }

  const insertedText = acceptedInserted.join('');
  const clampedValue = prefixText + insertedText + suffixText;
  return {
    value: clampedValue,
    prevented: clampedValue !== nextValue,
    caretCodeUnits: prefixText.length + insertedText.length,
  };
}

export function paymentRemarksValidationMessage(
  value: string,
  language: 'en' | 'bn',
  options?: { prevented?: boolean; externalError?: string | null },
): string | null {
  const bn = language === 'bn';
  if (paymentRemarksUtf8Bytes(value) > MAX_PAYMENT_REMARKS_UTF8_BYTES) {
    return bn
      ? 'মন্তব্য সর্বোচ্চ ১৬,০০০ বাইট হতে পারে। অতিরিক্ত অংশ কমান।'
      : 'Maximum 16,000 bytes allowed. Shorten the remarks to continue.';
  }
  if (paymentRemarksLength(value) > MAX_PAYMENT_REMARKS_CHARACTERS) {
    return bn
      ? 'সর্বোচ্চ ৪৫০ অক্ষর অনুমোদিত। চালিয়ে যেতে মন্তব্য ৪৫০ অক্ষর বা তার কম করুন।'
      : 'Maximum 450 characters allowed. Shorten the remarks to 450 characters or fewer.';
  }
  if (options?.externalError) {
    return options.externalError;
  }
  if (options?.prevented) {
    return bn
      ? 'সর্বোচ্চ ৪৫০ অক্ষর পূর্ণ হয়েছে। অতিরিক্ত অক্ষর যোগ করা হয়নি।'
      : 'Maximum 450 characters reached. Extra characters were not added.';
  }
  return null;
}
