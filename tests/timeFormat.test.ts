import test from 'node:test';
import assert from 'node:assert/strict';
import { formatUiDateOnly, formatUiDateTime, formatUiTimeOnly, parseDateOnly } from '../src/utils/timeFormat';

test('formatUiDateTime uses explicit 12-hour uppercase AM/PM clock in Asia/Dhaka for EN timestamps', () => {
  // 2026-04-15T08:30:00Z = 14:30 Asia/Dhaka (2:30 PM)
  const afternoon = formatUiDateTime('2026-04-15T08:30:00Z', 'en');
  assert.match(afternoon, /2:30\s*PM/);
  assert.doesNotMatch(afternoon, /\b14:30\b/);

  // 2026-04-15T03:05:00Z = 09:05 Asia/Dhaka (9:05 AM)
  const morning = formatUiDateTime('2026-04-15T03:05:00Z', 'en');
  assert.match(morning, /9:05\s*AM/);

  // Exact midnight Asia/Dhaka: 2026-04-14T18:00:00Z = 00:00 Asia/Dhaka (12:00 AM)
  const exactMidnight = formatUiDateTime('2026-04-14T18:00:00Z', 'en');
  assert.match(exactMidnight, /12:00\s*AM/);

  // Exact noon Asia/Dhaka: 2026-04-15T06:00:00Z = 12:00 Asia/Dhaka (12:00 PM)
  const exactNoon = formatUiDateTime('2026-04-15T06:00:00Z', 'en');
  assert.match(exactNoon, /12:00\s*PM/);

  // 5:30 AM and 6:00 AM Asia/Dhaka boundaries
  assert.match(formatUiDateTime('2026-04-14T23:30:00Z', 'en'), /5:30\s*AM/);
  assert.match(formatUiDateTime('2026-04-15T00:00:00Z', 'en'), /6:00\s*AM/);
});

test('formatUiDateTime supports Bengali locale without 24-hour clock output', () => {
  const bnAfternoon = formatUiDateTime('2026-04-15T08:30:00Z', 'bn');
  assert.ok(bnAfternoon.length > 0);
  assert.doesNotMatch(bnAfternoon, /\b14:30\b/);
  assert.doesNotMatch(bnAfternoon, /১৪:৩০/);

  const bnEarlyMorning = formatUiDateTime('2026-04-14T23:30:00Z', 'bn');
  assert.ok(bnEarlyMorning.length > 0);
  const bnMorning = formatUiDateTime('2026-04-15T00:00:00Z', 'bn');
  assert.ok(bnMorning.length > 0);
});

test('formatUiDateTime never invents a 12:00 AM timestamp for date-only ISO strings', () => {
  const enDateOnly = formatUiDateTime('2026-10-24', 'en');
  assert.equal(enDateOnly, formatUiDateOnly('2026-10-24', 'en'));
  assert.doesNotMatch(enDateOnly, /am|pm/i);

  const bnDateOnly = formatUiDateTime('2026-10-24', 'bn');
  assert.equal(bnDateOnly, formatUiDateOnly('2026-10-24', 'bn'));
});

test('parseDateOnly and formatUiDate* reject impossible rollover calendar dates like 2026-02-31', () => {
  assert.equal(parseDateOnly('2026-02-31'), null);
  assert.equal(parseDateOnly('2026-04-31'), null);
  assert.equal(parseDateOnly('2026-13-01'), null);
  assert.ok(parseDateOnly('2026-02-28') instanceof Date);
  assert.equal(formatUiDateOnly('2026-02-31', 'en'), '—');
  assert.equal(formatUiDateTime('2026-02-31', 'en'), '—');
  assert.equal(formatUiDateTime('2026-02-31T10:30:00Z', 'en'), '—');
  assert.equal(formatUiTimeOnly('2026-02-31T10:30:00Z', 'en'), '—');
});

test('formatUiDateTime and formatUiTimeOnly handle invalid or empty inputs gracefully', () => {
  assert.equal(formatUiDateTime('', 'en'), '—');
  assert.equal(formatUiDateTime(null, 'bn', { fallback: 'তথ্য নেই' }), 'তথ্য নেই');
  assert.equal(formatUiDateTime('not-a-date', 'en', { fallback: 'Not recorded' }), 'Not recorded');
  assert.equal(formatUiTimeOnly('2026-10-24', 'en'), '—');
  assert.match(formatUiTimeOnly('2026-04-15T08:30:00Z', 'en'), /2:30\s*PM/);
});
