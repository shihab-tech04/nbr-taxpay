import test from 'node:test';
import assert from 'node:assert/strict';
import { formatUiDateOnly, formatUiDateTime, formatUiTimeOnly } from '../src/utils/timeFormat';

test('formatUiDateTime uses explicit 12-hour AM/PM clock in Asia/Dhaka for EN timestamps', () => {
  // 2026-04-15T08:30:00Z = 14:30 Asia/Dhaka (2:30 pm)
  const afternoon = formatUiDateTime('2026-04-15T08:30:00Z', 'en');
  assert.match(afternoon, /2:30\s*(pm|PM)/);
  assert.doesNotMatch(afternoon, /\b14:30\b/);

  // 2026-04-15T03:05:00Z = 09:05 Asia/Dhaka (9:05 am)
  const morning = formatUiDateTime('2026-04-15T03:05:00Z', 'en');
  assert.match(morning, /9:05\s*(am|AM)/);

  // Midnight Asia/Dhaka: 2026-04-14T18:05:00Z = 00:05 Asia/Dhaka (12:05 am)
  const midnight = formatUiDateTime('2026-04-14T18:05:00Z', 'en');
  assert.match(midnight, /12:05\s*(am|AM)/);
});

test('formatUiDateTime supports Bengali locale without 24-hour clock output', () => {
  const bn = formatUiDateTime('2026-04-15T08:30:00Z', 'bn');
  assert.ok(bn.length > 0);
  assert.doesNotMatch(bn, /\b14:30\b/);
  assert.doesNotMatch(bn, /১৪:৩০/);
});

test('formatUiDateTime never invents a 12:00 am timestamp for date-only ISO strings', () => {
  const enDateOnly = formatUiDateTime('2026-10-24', 'en');
  assert.equal(enDateOnly, formatUiDateOnly('2026-10-24', 'en'));
  assert.doesNotMatch(enDateOnly, /am|pm/i);

  const bnDateOnly = formatUiDateTime('2026-10-24', 'bn');
  assert.equal(bnDateOnly, formatUiDateOnly('2026-10-24', 'bn'));
});

test('formatUiDateTime and formatUiTimeOnly handle invalid or empty inputs gracefully', () => {
  assert.equal(formatUiDateTime('', 'en'), '—');
  assert.equal(formatUiDateTime(null, 'bn', { fallback: 'তথ্য নেই' }), 'তথ্য নেই');
  assert.equal(formatUiDateTime('not-a-date', 'en', { fallback: 'Not recorded' }), 'Not recorded');
  assert.equal(formatUiTimeOnly('2026-10-24', 'en'), '—');
  assert.match(formatUiTimeOnly('2026-04-15T08:30:00Z', 'en'), /2:30\s*(pm|PM)/);
});

test('English day periods are uppercase without changing the selected time zone or Bengali output', () => {
  assert.match(formatUiTimeOnly('2026-04-15T06:00:00Z', 'en'), /^12:00\sPM$/);
  assert.match(formatUiTimeOnly('2026-04-14T18:00:00Z', 'en'), /^12:00\sAM$/);
  assert.match(formatUiTimeOnly('2026-04-15T06:00:00Z', 'en', { timeZone: 'UTC' }), /^0?6:00\sAM$/);
  assert.match(formatUiDateTime('2026-04-15T08:30:00Z', 'en'), /2:30\s*PM$/);
  const date = new Date('2026-04-15T08:30:00Z');
  const bn = new Intl.DateTimeFormat('bn-BD', {timeStyle:'short',hour12:true,timeZone:'Asia/Dhaka'}).format(date);
  assert.equal(formatUiTimeOnly(date, 'bn'), bn);
  assert.equal(date.toISOString(), '2026-04-15T08:30:00.000Z');
});

test('invalid calendar-only values fail closed instead of rolling into another financial date', () => {
  for (const language of ['en','bn'] as const) {
    assert.equal(formatUiDateOnly('2026-02-31', language), '—');
    assert.equal(formatUiDateTime('2025-02-29', language, { fallback: 'Unavailable' }), 'Unavailable');
    assert.equal(formatUiTimeOnly('2024-02-29', language), '—');
    assert.notEqual(formatUiDateOnly('2024-02-29', language), '—');
    assert.equal(formatUiDateOnly('2024-02-29', language, {timeZone:'America/Los_Angeles'}), formatUiDateOnly('2024-02-29', language));
  }
});
