const UNMASKED_LOOKUP_PLACEHOLDERS = new Set([
  'Not provided',
  'দেওয়া হয়নি',
  'দেওয়া হয়নি',
]);

// Matches extended grapheme clusters accurately when Intl.Segmenter is unavailable:
// CRLF, regional-indicator flag pairs, ZWJ/modifier pictographs, Bengali conjunct chains,
// and generic base + combining/variation/ZWJ marks. Uncertain strings fail closed in callers.
const FALLBACK_GRAPHEME_CLUSTER =
  /\r\n|(?:\p{Regional_Indicator}{2})|(?:\p{Extended_Pictographic}(?:[\uFE0E\uFE0F\p{Emoji_Modifier}\p{M}\u200C])*(?:\u200D\p{Extended_Pictographic}(?:[\uFE0E\uFE0F\p{Emoji_Modifier}\p{M}\u200C])*)*)|(?:[\u0995-\u09B9\u09DC-\u09DF\u09CE](?:[\p{M}\u200D]*(?:\u09CD\u200D?[\u0995-\u09B9\u09DC-\u09DF\u09CE]))*[\p{M}\u200C\u200D\uFE0E\uFE0F]*)|(?:[^\p{M}\u200C\u200D\r\n][\p{M}\u200C\u200D\uFE0E\uFE0F]*)/gu;

export function segmentGraphemes(input: string): string[] {
  if (!input) return [];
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
