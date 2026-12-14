/**
 * Pure, framework-agnostic utilities for Sohojkor's unified table structure:
 * - Assessment year filter option normalization & sorting
 * - Active filter counting (for icon-only Filter button indicator)
 * - Formula-injection-safe RFC 4180 CSV generation (UTF-8 BOM for Bengali Excel parity)
 * - Safe pagination slicing & range calculation
 */

export const ASSESSMENT_YEAR_PATTERN = /^20\d{2}-(?:20)?\d{2}$/;

/** Normalize a shorthand year like "2026-27" or dash variants to canonical "2026-2027" when possible. */
export function normalizeAssessmentYearValue(raw: string | null | undefined): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[\u2013\u2014]/g, '-');
  if (!cleaned) return '';
  const shortMatch = cleaned.match(/^(20\d{2})-(\d{2})$/);
  if (shortMatch) {
    const startYear = Number(shortMatch[1]);
    const endTwo = Number(shortMatch[2]);
    const century = Math.floor(startYear / 100) * 100;
    return `${startYear}-${century + endTwo}`;
  }
  return cleaned;
}

/** Collect unique, descending-sorted assessment year options from row values and fallback list. */
export function collectAssessmentYearOptions(
  rowYears: readonly (string | null | undefined)[],
  fallbackYears: readonly string[] = [],
  includeNonStandard = false,
): string[] {
  const seen = new Set<string>();
  for (const candidate of [...fallbackYears, ...rowYears]) {
    const trimmed = String(candidate ?? '').trim();
    if (!trimmed || trimmed === 'all' || trimmed === '—' || trimmed === '-') continue;
    if (!includeNonStandard && !ASSESSMENT_YEAR_PATTERN.test(trimmed)) continue;
    seen.add(trimmed);
  }
  return [...seen].sort((a, b) => b.localeCompare(a));
}

/** Count active filter parameters (excluding empty/default values such as 'all', '', false, null, undefined). */
export function countActiveTableFilters(
  values: ReadonlyArray<string | boolean | null | undefined>,
  defaultTokens: readonly string[] = ['all', 'ALL', ''],
): number {
  const defaults = new Set(defaultTokens);
  let count = 0;
  for (const value of values) {
    if (value === null || value === undefined || value === false) continue;
    if (value === true) {
      count += 1;
      continue;
    }
    const trimmed = value.trim();
    if (!trimmed || defaults.has(trimmed)) continue;
    count += 1;
  }
  return count;
}

/** Escape a single CSV cell per RFC 4180 while neutralizing spreadsheet formula prefixes (=, +, -, @, tab, CR). */
export function escapeSafeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** Build a UTF-8 BOM CSV string from column headers and tabular string/number rows. */
export function buildTableCsvContent(
  headers: readonly string[],
  rows: readonly (readonly (string | number | null | undefined)[])[],
): string {
  const headerLine = headers.map((cell) => escapeSafeCsvCell(cell)).join(',');
  const bodyLines = rows.map((row) => row.map((cell) => escapeSafeCsvCell(cell)).join(','));
  return `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
}

/** Trigger a browser download for a generated CSV string. */
export function downloadTableCsv(
  filename: string,
  headers: readonly string[],
  rows: readonly (readonly (string | number | null | undefined)[])[],
): void {
  const content = buildTableCsvContent(headers, rows);
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export interface PaginatedRowsResult<Row> {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
  from: number;
  to: number;
  rows: Row[];
}

/** Clamp page bounds and slice a row collection safely. */
export function paginateRows<Row>(
  rows: readonly Row[],
  requestedPage: number,
  requestedPerPage: number,
): PaginatedRowsResult<Row> {
  const perPage = Number.isFinite(requestedPerPage) && requestedPerPage > 0 ? Math.trunc(requestedPerPage) : 10;
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const safePage = Number.isFinite(requestedPage)
    ? Math.max(1, Math.min(totalPages, Math.trunc(requestedPage)))
    : 1;
  const startIndex = (safePage - 1) * perPage;
  const sliced = rows.slice(startIndex, startIndex + perPage);
  const from = total === 0 ? 0 : startIndex + 1;
  const to = Math.min(startIndex + sliced.length, total);
  return {
    page: safePage,
    perPage,
    total,
    totalPages,
    from,
    to,
    rows: sliced,
  };
}
