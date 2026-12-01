import test from 'node:test';
import assert from 'node:assert/strict';
import {maskTransactionTin,maskTransactionName,maskTransactionPassport,transactionMoreLabel} from '../src/services/transactionTableSummary';

test('transaction table masks middle TIN digits and historical fallback names',()=>{
  assert.equal(maskTransactionTin('123456789012'),'1234••••9012');
  assert.equal(maskTransactionTin('1234567890123'),'1234•••••0123');
  assert.equal(maskTransactionTin('GUEST'),'');
  assert.equal(maskTransactionTin(null),'');
  assert.equal(maskTransactionName('TIN 123456789012'),'TIN 1234••••9012');
  assert.equal(maskTransactionName('Karim Hasan'),'Karim Hasan');
});
test('transaction passport never shows more than the last four characters',()=>{
  assert.equal(maskTransactionPassport('AB1234567','en'),'Passport: ••••4567');
  assert.equal(maskTransactionPassport('••••1234','en'),'Passport: ••••1234');
  assert.equal(maskTransactionPassport('','en'),'');
});
test('compact count shows additional, not total, people',()=>{
  assert.equal(transactionMoreLabel(3,'en'),'+3 more');
  assert.equal(transactionMoreLabel(3,'bn'),'আরও 3 টি');
});
