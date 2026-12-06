import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  formatFrequentHeadLastUsed,
  frequentHeadDisplayLabel,
  FREQUENT_HEAD_LABEL_LIMIT,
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


test('frequent-head label has one 22-grapheme budget and preserves the original text and Bengali clusters',()=>{
  const english='Advance tax on cigarette manufacturer';
  assert.equal(frequentHeadDisplayLabel('Advance tax','en'),'Advance tax');
  assert.equal(frequentHeadDisplayLabel('x'.repeat(21),'en'),'x'.repeat(21));
  assert.equal(frequentHeadDisplayLabel('x'.repeat(22),'en'),'x'.repeat(22));
  assert.equal(frequentHeadDisplayLabel('x'.repeat(23),'en'),'x'.repeat(21)+'…');
  assert.equal(frequentHeadDisplayLabel(english,'en'),english.slice(0,21)+'…');
  const bengali='কর্মসংস্থান'.repeat(8);
  const segments=Array.from(new Intl.Segmenter('bn-BD',{granularity:'grapheme'}).segment(bengali),item=>item.segment);
  assert.equal(frequentHeadDisplayLabel(segments.slice(0,21).join(''),'bn'),segments.slice(0,21).join(''));
  assert.equal(frequentHeadDisplayLabel(segments.slice(0,22).join(''),'bn'),segments.slice(0,22).join(''));
  const truncated=frequentHeadDisplayLabel(segments.slice(0,23).join(''),'bn');
  assert.equal(truncated,segments.slice(0,FREQUENT_HEAD_LABEL_LIMIT-1).join('')+'…');
  assert.equal(Array.from(new Intl.Segmenter('bn-BD',{granularity:'grapheme'}).segment(truncated)).length,FREQUENT_HEAD_LABEL_LIMIT);
});

test('PH-01: frequent-head shortcuts remove duplicate native title and style a single black custom tooltip',()=>{
  const component=readFileSync('src/components/screens/FrequentPaymentHeadShortcuts.tsx','utf8');
  const css=readFileSync('src/styles/taxpay-category-directory.css','utf8');
  assert.doesNotMatch(component,/\btitle\s*=/);
  assert.match(component,/role="tooltip"/);
  assert.match(component,/aria-describedby/);
  assert.match(css,/\.other-tax-frequent-tooltip\s*\{[^}]*background:\s*#111827;[^}]*color:\s*#ffffff;/);
});
