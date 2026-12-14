export function normalizeAssessmentYearValue(value: string | null | undefined): string {
  const raw = String(value ?? '').trim();
  if (!raw || raw === '—' || raw === '-') return '';
  const shortMatch = /^(\d{4})-(\d{2})$/.exec(raw);
  if (shortMatch) {
    return `${shortMatch[1]}-${shortMatch[1].slice(0, 2)}${shortMatch[2]}`;
  }
  return raw;
}

export function collectAssessmentYearOptions(
  values: readonly (string | null | undefined)[],
  fallbackYears: readonly string[] = [],
  includeFallbackAlways = false,
): string[] {
  const set = new Set<string>();
  const source = includeFallbackAlways || values.length === 0 ? [...values, ...fallbackYears] : [...values, ...fallbackYears];
  for (const raw of source) {
    const normalized = normalizeAssessmentYearValue(raw);
    if (/^\d{4}-\d{4}$/.test(normalized)) {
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
  return {
    rows,
    page: safePage,
    totalPages,
    start: allRows.length === 0 ? 0 : startIndex + 1,
    end: Math.min(allRows.length, startIndex + rows.length),
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const text = String(value ?? '');
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function downloadTableCsv(
  filename: string,
  headers: readonly string[],
  rows: readonly (readonly (string | number | null | undefined)[])[],
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const csv = `\uFEFF${lines.join('\r\n')}`;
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
