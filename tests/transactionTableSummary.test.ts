import test from 'node:test';
import assert from 'node:assert/strict';
import {maskTransactionTin,maskTransactionName,maskTransactionPassport,transactionMoreLabel,savedTinFromBeneficiary,transactionBeneficiaryFallback} from '../src/services/transactionTableSummary';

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

import {ledgerDisplayParties} from '../src/services/transactionTableSummary';

test('imported tax deductions follow approved taxpayer-to-source display without mutating legal identity',()=>{
  for(const source of ['BRTA','e-TDS','iBAS++','NSD','Sub-Registrar Office','Bank','SA Coder']){
    const event={sourceCode:source,source,taxpayerName:'Recorded taxpayer',taxpayerTin:'123456789012',payerName:'Recorded deductor',payerTin:'234567890123'};
    const before=JSON.stringify(event);
    assert.deepEqual(ledgerDisplayParties(event,'en'),{by:[{name:'Recorded taxpayer',tin:'123456789012'}],for:[{name:source}]});
    assert.equal(JSON.stringify(event),before);
  }
  assert.deepEqual(ledgerDisplayParties({source:'Sohojkor',payerName:'Payer',taxpayerName:'Recipient'},'en'),{by:[{name:'Payer',tin:undefined}],for:[{name:'Recipient',tin:undefined}]});
  assert.deepEqual(ledgerDisplayParties({sourceCode:'BRTA',source:'BRTA'},'en'),{by:[],for:[{name:'BRTA'}]});
});

test('external saved-recipient identifiers remain masked in EN/BN fallback labels',()=>{
  assert.equal(savedTinFromBeneficiary('SAVED_TIN:123456789012'),'123456789012');
  assert.equal(savedTinFromBeneficiary('SAVED_TIN:1234567890123'),'1234567890123');
  assert.equal(savedTinFromBeneficiary('SAVED_TIN:12345678901'),null);
  assert.equal(savedTinFromBeneficiary('user19'),null);
  assert.equal(transactionBeneficiaryFallback('SAVED_TIN:123456789012','en'),'Taxpayer 1234••••9012');
  assert.equal(transactionBeneficiaryFallback('SAVED_TIN:1234567890123','en'),'Taxpayer 1234•••••0123');
  assert.equal(transactionBeneficiaryFallback('SAVED_TIN:123456789012','bn'),'করদাতা 1234••••9012');
  assert.equal(transactionBeneficiaryFallback('user19','en'),'user19');
});
