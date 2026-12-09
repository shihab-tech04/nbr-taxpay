const UNMASKED_LOOKUP_PLACEHOLDERS = new Set([
  'Not provided',
  'দেওয়া হয়নি',
  'দেওয়া হয়নি',
]);

const FALLBACK_GRAPHEME_CLUSTER = /\P{M}\p{M}*(?:(?:\u09CD|\u200D|\u200C)\P{M}\p{M}*)*/gu;

export function segmentGraphemes(input: string): string[] {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return [...segmenter.segment(input)].map((part) => part.segment);
  }
  const clusters = input.match(FALLBACK_GRAPHEME_CLUSTER);
  if (!clusters || clusters.join('') !== input) {
    return [];
  }
  return clusters;
}

export function maskDisplayName(raw: string | null | undefined): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  const graphemes = segmentGraphemes(trimmed);
  if (graphemes.length <= 4) return '****';
  const hiddenCount = Math.max(1, graphemes.length - 4);
  return `${graphemes.slice(0, 2).join('')}${'*'.repeat(hiddenCount)}${graphemes.slice(-2).join('')}`;
}

export function maskLookupDisplayName(
  raw: string | null | undefined,
  fallback = '',
): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return fallback;
  if (UNMASKED_LOOKUP_PLACEHOLDERS.has(trimmed) || (fallback && trimmed === fallback)) {
    return trimmed;
  }
  return maskDisplayName(trimmed);
}
