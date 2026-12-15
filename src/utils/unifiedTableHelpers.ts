export function normalizeAssessmentYearValue(value: string | null | undefined): string {
  const raw = String(value ?? '')
    .trim()
    .replace(/[–—]/g, '-');
  if (!raw || raw === '-') return '';
  const shortMatch = /^(\d{4})-(\d{2})$/.exec(raw);
  if (shortMatch) {
    return `${shortMatch[1]}-${shortMatch[1].slice(0, 2)}${shortMatch[2]}`;
  }
  return raw;
}

export function collectAssessmentYearOptions(
  values: readonly (string | null | undefined)[],
  fallbackYears: readonly string[] = [],
  allowNonStandard = false,
): string[] {
  const set = new Set<string>();
  const source = [...values, ...fallbackYears];
  for (const raw of source) {
    const normalized = normalizeAssessmentYearValue(raw);
    if (!normalized || normalized.toLowerCase() === 'all') continue;
    if (/^\d{4}-\d{4}$/.test(normalized)) {
      set.add(normalized);
    } else if (allowNonStandard) {
      set.add(normalized);
    }
  }
  return [...set].sort((a, b) => b.localeCompare(a));
}

export function countActiveTableFilters(
  values: readonly (string | number | boolean | null | undefined)[],
): number {
  let count = 0;
  for (const value of values) {
    if (value === null || value === undefined || value === false) continue;
    const text = String(value).trim();
    if (!text || text.toLowerCase() === 'all') continue;
    count += 1;
  }
  return count;
}

export interface PaginatedRowsResult<T> {
  rows: T[];
  page: number;
  totalPages: number;
  start: number;
  end: number;
  from: number;
  to: number;
}

export function paginateRows<T>(
  allRows: readonly T[],
  page: number,
  perPage: number,
): PaginatedRowsResult<T> {
  const safePerPage = Math.max(1, Math.floor(perPage) || 10);
  const totalPages = Math.max(1, Math.ceil(allRows.length / safePerPage));
  const safePage = Math.max(1, Math.min(Math.floor(page) || 1, totalPages));
  const startIndex = (safePage - 1) * safePerPage;
  const rows = allRows.slice(startIndex, startIndex + safePerPage);
  const from = allRows.length === 0 ? 0 : startIndex + 1;
  const to = Math.min(allRows.length, startIndex + rows.length);
  return {
    rows,
    page: safePage,
    totalPages,
    start: from,
    end: to,
    from,
    to,
  };
}

export function escapeSafeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '""';
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildTableCsvContent(
  headers: readonly string[],
  rows: readonly (readonly (string | number | null | undefined)[])[],
): string {
  const lines = [
    headers.map(escapeSafeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeSafeCsvCell).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadTableCsv(
  filename: string,
  headers: readonly string[],
  rows: readonly (readonly (string | number | null | undefined)[])[],
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const csv = buildTableCsvContent(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
