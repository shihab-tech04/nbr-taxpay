import assert from 'node:assert/strict';
import test from 'node:test';
import {deriveGiftTaxJourney} from '../src/services/giftTaxJourney.ts';

test('zero tax skips payer and remarks', () => {
    assert.deepEqual(deriveGiftTaxJourney(0), {
      stages: ['parties', 'gift', 'preview'], nextAfterGift: 'preview',
      previewAction: 'generate-certificate', showPaymentRemarks: false,
    });
});

test('every positive-tax journey collects the declared role and receipt details', () => {
    const result = deriveGiftTaxJourney(1);
    assert.deepEqual(result, {
      stages: ['parties', 'gift', 'payer', 'preview'],
      nextAfterGift: 'payer',
      previewAction: 'make-payment', showPaymentRemarks: true,
    });
});

test('invalid or missing calculations never enable either completion action', () => {
  for (const amount of [null, NaN, Infinity, -Infinity, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(deriveGiftTaxJourney(amount), null);
  }
});

test('recalculation from positive to zero or zero to positive recalculates stage and action', () => {
  assert.equal(deriveGiftTaxJourney(100)?.nextAfterGift, 'payer');
  assert.equal(deriveGiftTaxJourney(0)?.previewAction, 'generate-certificate');
  assert.equal(deriveGiftTaxJourney(100)?.previewAction, 'make-payment');
  assert.equal(deriveGiftTaxJourney(100)?.nextAfterGift, 'payer');
});
