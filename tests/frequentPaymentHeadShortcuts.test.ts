import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  formatFrequentHeadLastUsed,
  resolveFrequentTooltipHeadId,
} from '../src/components/screens/FrequentPaymentHeadShortcuts';

test('keyboard focus wins over a stationary pointer hover while navigating shortcuts',()=>{
  assert.equal(resolveFrequentTooltipHeadId(107,57,'focus'),107);
});

test('a new pointer hover shows its tooltip and leaving restores the focused tooltip',()=>{
  assert.equal(resolveFrequentTooltipHeadId(107,57,'hover'),57);
  assert.equal(resolveFrequentTooltipHeadId(107,null,'focus'),107);
});

test('no hovered or focused shortcut means no active tooltip',()=>{
  assert.equal(resolveFrequentTooltipHeadId(null,null,'focus'),null);
});

test('Group 23 formats lastUsedAt strictly in Asia/Dhaka and omits invalid timestamps without throwing or fabricating dates',()=>{
  // 2026-12-05T18:30:00Z is 2026-12-06 00:30 in Asia/Dhaka (UTC+6).
  assert.equal(formatFrequentHeadLastUsed('2026-12-05T18:30:00.000Z','en'),'6 Dec');
  const bnLabel=formatFrequentHeadLastUsed('2026-12-05T18:30:00.000Z','bn');
  assert.ok(bnLabel && /৬/.test(bnLabel), `Expected Bengali day ৬ in Asia/Dhaka date, got ${bnLabel}`);

  // Invalid / empty timestamps return null instead of throwing RangeError or inventing a date.
  for (const bad of ['', '   ', 'not-a-date', 'NaN']) {
    assert.equal(formatFrequentHeadLastUsed(bad, 'en'), null);
    assert.equal(formatFrequentHeadLastUsed(bad, 'bn'), null);
  }
});

test('Group 23 OtherTaxBatchComposer provides loading state, retry on unavailable history, recovery refresh, and owner-key reset',()=>{
  const composer=readFileSync('src/components/screens/OtherTaxBatchComposer.tsx','utf8');
  assert.match(composer,/data-testid="frequent-category-loading"/);
  assert.match(composer,/data-testid="frequent-category-retry"/);
  assert.match(composer,/taxpay:story-payments-recovered/);
  assert.match(composer,/<FrequentPaymentHeadShortcuts key=\{ownerKey\}/);
});

