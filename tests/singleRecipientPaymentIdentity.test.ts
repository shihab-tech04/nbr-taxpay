import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSingleRecipientSnapshot,parseSingleRecipientSnapshot,singleRecipientFields,readSingleRecipientSnapshot,singleRecipientReadbackMatches} from '../src/contracts/singleRecipientPaymentIdentity';

const first=makeSingleRecipientSnapshot('111111111111','Recorded donor');
const second=makeSingleRecipientSnapshot('909000000013','Recorded recipient');
const unknown=makeSingleRecipientSnapshot('987654321098','Recorded external recipient');
const details=(s=second):Record<string,unknown>=>{
  const fields=singleRecipientFields(s);
  return {...fields,payerTin:'111111111111',payerMode:'OTHER',lines:[{headId:125}],receiptSnapshot:{...structuredClone(fields),paymentCategory:'TAX_WITH_RETURN',items:[{headId:125}]}};
};
test('both exact sample aliases resolve without treating the payer as recipient',()=>{
  assert.equal(first.taxZone,'Taxes Zone 1');
  assert.equal(second.taxCircle,'circle-13');
  assert.equal(second.taxRange,'Range-13');
  assert.equal(makeSingleRecipientSnapshot('9000000000013','Recipient').taxRange,second.taxRange);
  assert.equal(makeSingleRecipientSnapshot('000000000000','Recipient').taxCircle,'circle-10');
});
test('unknown has explicit unavailable jurisdiction and no guessed field',()=>{
  assert.equal(unknown.jurisdictionSource,'UNAVAILABLE');
  assert.equal(unknown.taxCircle,undefined);
  assert.equal(readSingleRecipientSnapshot(details(unknown))?.taxRange,undefined);
  assert.equal(singleRecipientFields(unknown).taxZone,'—');
  assert.equal(Object.hasOwn(singleRecipientFields(unknown),'taxRange'),false);
});
test('all five fields and exact snapshot survive serialization',()=>{
  const d=details();
  assert.deepEqual(readSingleRecipientSnapshot(d),second);
  assert.equal(singleRecipientReadbackMatches(d,JSON.parse(JSON.stringify(d))),true);
});
test('swapping payer or recipient fields cannot silently change original taxpayer',()=>{
  const d=details();d.taxpayerTin=first.taxpayerTin;
  assert.equal(readSingleRecipientSnapshot(d),null);
  assert.equal(singleRecipientReadbackMatches(details(),d),false);
});
test('reject receipt Circle or Range drift even if nested copy stays intact',()=>{
  const d=details();const s=d.receiptSnapshot as Record<string,unknown>;
  s.taxCircle=first.taxCircle;
  assert.equal(readSingleRecipientSnapshot(d),null);
  s.taxCircle=second.taxCircle;delete s.taxRange;
  assert.equal(readSingleRecipientSnapshot(d),null);
});
test('reject swapped or dropped nested snapshots',()=>{
  const d=details();const s=d.receiptSnapshot as Record<string,unknown>;
  s.recipientIdentitySnapshot=first;
  assert.equal(singleRecipientReadbackMatches(details(),d),false);
  delete s.recipientIdentitySnapshot;
  assert.equal(readSingleRecipientSnapshot(d),null);
});
test('legacy exact requests are unchanged, new marker cannot disappear',()=>{
  assert.equal(singleRecipientReadbackMatches({taxpayerTin:'111111111111'},{taxpayerTin:'111111111111'}),true);
  assert.equal(singleRecipientReadbackMatches(details(),{}),false);
  assert.equal(singleRecipientReadbackMatches({},details()),false);
});
test('multi-recipient or Travel Tax cannot claim the single-recipient contract',()=>{
  const d=details();d.allocations=[];
  assert.equal(readSingleRecipientSnapshot(d),null);
  delete d.allocations;(d.receiptSnapshot as Record<string,unknown>).paymentCategory='TRAVEL_TAX';
  assert.equal(readSingleRecipientSnapshot(d),null);
});
test('reject forged provenance, missing range, extra or invalid identity fields',()=>{
  assert.equal(parseSingleRecipientSnapshot({...second,jurisdictionSource:'REGISTRATION'}),null);
  assert.equal(parseSingleRecipientSnapshot({...second,taxRange:undefined}),null);
  assert.equal(parseSingleRecipientSnapshot({...unknown,taxCircle:'Payer circle'}),null);
  assert.equal(parseSingleRecipientSnapshot({...second,ownerUid:'forged'}),null);
  assert.throws(()=>makeSingleRecipientSnapshot('123','Recipient'));
});
