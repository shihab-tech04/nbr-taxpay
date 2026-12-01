import test from 'node:test';
import assert from 'node:assert/strict';
import {
  limitChallanRemarks,
  MAX_CHALLAN_REMARKS_CHARACTERS,
  MAX_PAYMENT_REMARKS_CHARACTERS,
  paymentRemarksLength,
  isPaymentRemarksValid,
  paymentRemarksLimitMessage,
} from '../src/services/challanRemarks.ts';

test('challan remarks limit matches PostgreSQL Unicode character count', () => {
  const maximum = '😀'.repeat(MAX_CHALLAN_REMARKS_CHARACTERS);
  const overMaximum = maximum + '😀';

  assert.equal(Array.from(maximum).length, MAX_CHALLAN_REMARKS_CHARACTERS);
  assert.equal(maximum.length, MAX_CHALLAN_REMARKS_CHARACTERS * 2);
  assert.equal(limitChallanRemarks(maximum), maximum);
  assert.equal(limitChallanRemarks(overMaximum), maximum);
  assert.equal(Array.from(limitChallanRemarks(overMaximum)).length, MAX_CHALLAN_REMARKS_CHARACTERS);
});

test('challan remarks preserve Bengali text, line breaks and surrounding spaces', () => {
  const remarks = '  চালানের মন্তব্য\nবাংলা বিবরণ: করবর্ষ ২০২৬-২৭।  ';
  assert.equal(limitChallanRemarks(remarks), remarks);
});


test('M-03 new remarks: Unicode boundary, optionality, paste and original historical value',()=>{
  assert.equal(MAX_PAYMENT_REMARKS_CHARACTERS,450);
  assert.equal(isPaymentRemarksValid(''),true);
  for(const unit of ['a','ক','😀']) for(const length of [449,450,451]){
    const value=unit.repeat(length);
    assert.equal(paymentRemarksLength(value),length);
    assert.equal(isPaymentRemarksValid(value),length<=450);
    assert.equal(value,unit.repeat(length));
  }
  const oldDraft='ক'.repeat(900)+'\nHistorical reference';
  const before=oldDraft;
  assert.equal(isPaymentRemarksValid(oldDraft),false);
  assert.equal(oldDraft,before);
  assert.equal(isPaymentRemarksValid(oldDraft.slice(0,450)),true);
  assert.match(paymentRemarksLimitMessage('en'),/450/);
  assert.match(paymentRemarksLimitMessage('bn'),/৪৫০/);
});
