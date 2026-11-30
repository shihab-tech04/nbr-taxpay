import assert from 'node:assert/strict';
import test from 'node:test';
import {deriveGiftTaxJourney} from '../src/services/giftTaxJourney.ts';

for (const ready of [false, true]) {
  test(`zero tax skips payer and remarks (payer ready=${ready})`, () => {
    assert.deepEqual(deriveGiftTaxJourney(0, ready), {
      stages: ['parties', 'gift', 'preview'], nextAfterGift: 'preview',
      previewAction: 'generate-certificate', showPaymentRemarks: false,
    });
  });
  test(`positive tax uses authorized payer completeness (payer ready=${ready})`, () => {
    const result = deriveGiftTaxJourney(1, ready);
    assert.deepEqual(result, {
      stages: ready ? ['parties', 'gift', 'preview'] : ['parties', 'gift', 'payer', 'preview'],
      nextAfterGift: ready ? 'preview' : 'payer',
      previewAction: 'make-payment', showPaymentRemarks: true,
    });
  });
}

test('invalid or missing calculations never enable either completion action', () => {
  for (const amount of [null, NaN, Infinity, -Infinity, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(deriveGiftTaxJourney(amount, true), null);
    assert.equal(deriveGiftTaxJourney(amount, false), null);
  }
});

test('recalculation from positive to zero or zero to positive recalculates stage and action', () => {
  assert.equal(deriveGiftTaxJourney(100, false)?.nextAfterGift, 'payer');
  assert.equal(deriveGiftTaxJourney(0, false)?.previewAction, 'generate-certificate');
  assert.equal(deriveGiftTaxJourney(100, false)?.previewAction, 'make-payment');
  assert.equal(deriveGiftTaxJourney(100, true)?.nextAfterGift, 'preview');
});
