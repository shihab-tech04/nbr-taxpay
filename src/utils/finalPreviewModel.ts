import { amountInTakaWords } from '../services/amountInWords';
import { maskTinForDisplay } from '../services/tinDisplay';

export type PreviewLanguage = 'en' | 'bn';

export interface PreviewJurisdictionInput {
  zone?: string | null;
  circle?: string | null;
  range?: string | null;
}

export interface PreviewJurisdictionLine {
  key: 'circle' | 'range' | 'zone';
  label: string;
  value: string;
}

export interface FinalPreviewAllocationLine {
  id: string;
  headLabel: string;
  assessmentYear: string;
  amount: number;
}

export interface FinalPreviewTaxpayerInput {
  id: string;
  name: string;
  tin: string;
  classification?: string | null;
  jurisdiction: PreviewJurisdictionInput;
  lines: FinalPreviewAllocationLine[];
}

export interface FinalPreviewTaxpayerGroup {
  id: string;
  name: string;
  tin: string;
  maskedTin: string;
  classification: string;
  jurisdictionLines: PreviewJurisdictionLine[];
  lines: FinalPreviewAllocationLine[];
}

const UNAVAILABLE_PATTERNS = [
  /^not\s+available$/i,
  /^n\/?a$/i,
  /^unavailable$/i,
  /^—$/,
  /^-$/,
  /^পাওয়া\s*যায়নি$/,
  /^পাওয়া\s*যায়নি$/,
];

function isUnavailableText(raw: string | null | undefined): boolean {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return true;
  return UNAVAILABLE_PATTERNS.some(pattern => pattern.test(trimmed));
}

/**
 * Normalizes jurisdiction metadata (e.g. "Taxes Zone 1", "circle-1", "Range-1")
 * into concise values ("1", "Dhaka-1") for the compact 3-line Tax jurisdiction column,
 * without mutating any underlying payment payload fields.
 */
export function formatCompactJurisdictionValue(
  raw: string | null | undefined,
  kind: 'circle' | 'range' | 'zone',
  language: PreviewLanguage,
): string {
  const unavailable = language === 'bn' ? 'পাওয়া যায়নি' : 'Not available';
  if (isUnavailableText(raw)) return unavailable;
  const trimmed = (raw ?? '').trim();

  const prefixPatterns: Record<'circle' | 'range' | 'zone', RegExp> = {
    circle: /^(?:taxes?\s+circle|circle|কর\s*সার্কেল|সার্কেল)\s*[:\-–—]?\s*/i,
    range: /^(?:taxes?\s+range|tax\s+range|range|কর\s*রেঞ্জ|রেঞ্জ)\s*[:\-–—]?\s*/i,
    zone: /^(?:taxes?\s+zone|tax\s+zone|zone|কর\s*অঞ্চল|অঞ্চল)\s*[:\-–—]?\s*/i,
  };

  const stripped = trimmed.replace(prefixPatterns[kind], '').trim();
  return stripped || trimmed;
}

export function buildJurisdictionLines(
  jurisdiction: PreviewJurisdictionInput,
  language: PreviewLanguage,
): PreviewJurisdictionLine[] {
  const bn = language === 'bn';
  return [
    {
      key: 'circle',
      label: bn ? 'সার্কেল' : 'Circle',
      value: formatCompactJurisdictionValue(jurisdiction.circle, 'circle', language),
    },
    {
      key: 'range',
      label: bn ? 'রেঞ্জ' : 'Range',
      value: formatCompactJurisdictionValue(jurisdiction.range, 'range', language),
    },
    {
      key: 'zone',
      label: bn ? 'অঞ্চল' : 'Zone',
      value: formatCompactJurisdictionValue(jurisdiction.zone, 'zone', language),
    },
  ];
}

export function buildFinalPreviewGroups(
  taxpayers: readonly FinalPreviewTaxpayerInput[],
  language: PreviewLanguage,
): FinalPreviewTaxpayerGroup[] {
  const unverified = language === 'bn' ? 'যাচাই হয়নি' : 'Unverified';
  return taxpayers
    .filter(person => Boolean(person.tin.trim()))
    .map(person => ({
      id: person.id,
      name: person.name.trim() || (language === 'bn' ? 'করদাতা' : 'Taxpayer'),
      tin: person.tin.trim(),
      maskedTin: maskTinForDisplay(person.tin.trim()),
      classification: person.classification?.trim() || unverified,
      jurisdictionLines: buildJurisdictionLines(person.jurisdiction, language),
      lines: person.lines.map(line => ({
        ...line,
        amount: Number.isFinite(line.amount) ? line.amount : 0,
      })),
    }));
}

export function formatFinalPreviewWords(amount: number, language: PreviewLanguage): string {
  return amountInTakaWords(amount, language) ?? '—';
}
