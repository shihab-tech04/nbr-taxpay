import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildTableCsvContent,
  collectAssessmentYearOptions,
  countActiveTableFilters,
  escapeSafeCsvCell,
  normalizeAssessmentYearValue,
  paginateRows,
} from '../src/utils/unifiedTableHelpers';

test('normalizeAssessmentYearValue normalizes shorthand years and dashes', () => {
  assert.equal(normalizeAssessmentYearValue('2026-27'), '2026-2027');
  assert.equal(normalizeAssessmentYearValue('2026–2027'), '2026-2027');
  assert.equal(normalizeAssessmentYearValue(' 2025—26 '), '2025-2026');
  assert.equal(normalizeAssessmentYearValue('2026-2027'), '2026-2027');
  assert.equal(normalizeAssessmentYearValue(''), '');
  assert.equal(normalizeAssessmentYearValue(null), '');
});

test('collectAssessmentYearOptions deduplicates, filters invalid values, and sorts descending', () => {
  const result = collectAssessmentYearOptions(
    ['2024-2025', '2026-2027', '—', '', null, 'all', '2025-2026', '2026-2027'],
    ['2026-2027', '2023-2024'],
  );
  assert.deepEqual(result, ['2026-2027', '2025-2026', '2024-2025', '2023-2024']);
});

test('collectAssessmentYearOptions supports non-standard tokens when opted in', () => {
  const result = collectAssessmentYearOptions(['2026-2027', 'Unavailable', '—'], [], true);
  assert.deepEqual(result, ['Unavailable', '2026-2027']);
});

test('countActiveTableFilters counts only non-default filter parameters', () => {
  assert.equal(countActiveTableFilters(['all', 'ALL', '', false, null, undefined]), 0);
  assert.equal(countActiveTableFilters(['2026-2027', 'all', '']), 1);
  assert.equal(countActiveTableFilters(['2026-2027', 'RECORDED', true, '2026-03-01', 'all']), 4);
});

test('escapeSafeCsvCell escapes quotes and neutralizes spreadsheet formula prefixes', () => {
  assert.equal(escapeSafeCsvCell('Plain text'), '"Plain text"');
  assert.equal(escapeSafeCsvCell('He said "OK"'), '"He said ""OK"""');
  assert.equal(escapeSafeCsvCell('=SUM(A1:A2)'), '"\'=SUM(A1:A2)"');
  assert.equal(escapeSafeCsvCell('+12345'), '"\'+12345"');
  assert.equal(escapeSafeCsvCell('-400'), '"\'-400"');
  assert.equal(escapeSafeCsvCell('@cmd'), '"\'@cmd"');
  assert.equal(escapeSafeCsvCell(null), '""');
});

test('buildTableCsvContent includes UTF-8 BOM and preserves Bengali text', () => {
  const csv = buildTableCsvContent(
    ['রেফারেন্স', 'করবর্ষ', 'পরিমাণ'],
    [['SK-001', '2026-2027', 1500]],
  );
  assert.ok(csv.startsWith('\uFEFF'));
  assert.equal(
    csv,
    '\uFEFF"রেফারেন্স","করবর্ষ","পরিমাণ"\r\n"SK-001","2026-2027","1500"',
  );
});

test('paginateRows clamps out-of-range pages and computes exact display bounds', () => {
  const items = Array.from({ length: 23 }, (_, idx) => idx + 1);
  const first = paginateRows(items, 1, 10);
  assert.equal(first.page, 1);
  assert.equal(first.totalPages, 3);
  assert.equal(first.from, 1);
  assert.equal(first.to, 10);
  assert.equal(first.rows.length, 10);

  const clampedHigh = paginateRows(items, 99, 10);
  assert.equal(clampedHigh.page, 3);
  assert.equal(clampedHigh.from, 21);
  assert.equal(clampedHigh.to, 23);
  assert.deepEqual(clampedHigh.rows, [21, 22, 23]);

  const empty = paginateRows([], 2, 10);
  assert.equal(empty.page, 1);
  assert.equal(empty.totalPages, 1);
  assert.equal(empty.from, 0);
  assert.equal(empty.to, 0);
  assert.deepEqual(empty.rows, []);
});
