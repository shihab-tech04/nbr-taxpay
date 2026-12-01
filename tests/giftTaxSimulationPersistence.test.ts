import assert from 'node:assert/strict';
import test from 'node:test';
import {giftTaxStoryInput,parsePendingGiftTax} from '../src/services/giftTaxSimulationPersistence';
import {bindPreviewStoryPayer} from '../src/services/simulatedPaymentStory';
import {makeConfirmedReceipt} from '../src/services/confirmedPaymentCertificate';
import {canViewPaymentCertificate} from '../src/services/paymentCertificateModel';
import type {GiftTaxPaymentInput} from '../src/services/giftTaxPaymentGateway';
const input:GiftTaxPaymentInput={donor:{tin:'111111111111',name:'User 1'},donee:{tin:'222222222222',name:'User 2',tag:'friends_family',relationship:'father',otherLabel:null},giftAmountMinor:250000000,estimatedTaxMinor:27200000,description:'Gift of property',giftDate:'2025-01-15',remarks:'বাংলা remarks\nExact',idempotencyKey:'00000000-0000-4000-8000-000000000101',payer:{name:'Sample Payer',phone:'01712345678',email:'',tin:'',noticeReference:''}};
const sessionId='00000000-0000-4000-8000-000000000102';
const id='00000000-0000-4000-8000-000000000103';
test('Gift Tax SQL payload, owner binding, receipt identity and amount reconcile',()=>{
 const story=giftTaxStoryInput(input,'BKASH',sessionId,'user1');
 const scoped=bindPreviewStoryPayer(story,{profileId:'user1',paymentSessionId:sessionId});
 assert.equal(scoped.service,'GIFT_TAX');
 assert.equal(scoped.details.payerId,'user1');
 assert.equal(scoped.details.payerMode,'SELF');
 assert.equal(scoped.amountMinor,27200000);
 assert.equal(scoped.details.assessmentYear,'2025-26');
 assert.equal(scoped.details.challanRemarks,input.remarks);
 assert.deepEqual(giftTaxStoryInput(input,'BKASH',sessionId,'user1'),story);
 const parent={id,service:scoped.service,amountMinor:scoped.amountMinor,status:'SIMULATED_SUCCESS',createdAt:'2026-11-24T06:00:00Z',details:scoped.details};
 const receipt=makeConfirmedReceipt(parent);
 assert.equal(receipt.paymentTransactionId,id);
 assert.equal(receipt.paymentCategory,'GIFT_TAX');
 assert.equal(receipt.totalAmount,272000);
 assert.equal(receipt.paymentRemarks,input.remarks);
 assert.equal(receipt.giftDetails?.donee.tin,input.donee.tin);
 assert.equal(receipt.allocationItems?.[0].taxpayerTin,input.donor.tin);
 assert.equal(receipt.allocationItems?.[0].taxpayerName,input.donor.name);
 assert.equal(receipt.taxCreditStatus,'NOT_APPLICABLE');
 assert.equal(canViewPaymentCertificate(receipt),false);
 assert.throws(()=>makeConfirmedReceipt({...parent,amountMinor:parent.amountMinor+1}));
 assert.throws(()=>giftTaxStoryInput({...input,estimatedTaxMinor:1},'BKASH',sessionId,'user1'));
});

test('R03 declared role and claim remain in local recovery but never alter authorized SQL payer mode, receipt or amount',()=>{
 const declared:GiftTaxPaymentInput={...input,declaredRole:'facilitator',relationshipClaim:'requested'};
 for(const profileId of ['user1','user2']){
  const original=giftTaxStoryInput(input,'BKASH',sessionId,profileId);
  const revised=giftTaxStoryInput(declared,'BKASH',sessionId,profileId);
  assert.equal(revised.details.payerMode,profileId==='user1'?'SELF':'OTHER');
  assert.deepEqual(revised,original);
  assert.deepEqual(bindPreviewStoryPayer(revised,{profileId,paymentSessionId:sessionId}),bindPreviewStoryPayer(original,{profileId,paymentSessionId:sessionId}));
 }
 const pending={profileId:'user1',sessionId,input:declared,method:'BKASH'};
 assert.deepEqual(parsePendingGiftTax(JSON.stringify(pending),{profileId:'user1',paymentSessionId:sessionId}),pending);
 assert.equal(giftTaxStoryInput(declared,'BKASH',sessionId,'user1').details.payerMode,'SELF');
});

test('Gift Tax recovery preserves the same input, method and key only for the matching fictional account and session',()=>{
 const preview={profileId:'user1' as const,paymentSessionId:sessionId};
 const pending={profileId:'user1',sessionId,input,method:'BKASH'};
 const raw=JSON.stringify(pending);
 assert.deepEqual(parsePendingGiftTax(raw,preview),pending);
 assert.equal(parsePendingGiftTax(raw,null),null);
 assert.equal(parsePendingGiftTax(raw,{...preview,profileId:'user2'}),null);
 assert.equal(parsePendingGiftTax(raw,{...preview,paymentSessionId:id}),null);
 assert.equal(parsePendingGiftTax(JSON.stringify({...pending,method:'UNKNOWN'}),preview),null);
 assert.equal(parsePendingGiftTax(JSON.stringify({...pending,input:{...input,estimatedTaxMinor:1}}),preview),null);
 assert.equal(parsePendingGiftTax(JSON.stringify({...pending,input:{...input,idempotencyKey:'not-a-uuid'}}),preview),null);
 assert.equal(parsePendingGiftTax('bad JSON',preview),null);
});


test('guest Gift Tax journal is scoped to the opaque session, not a profile or a different session',()=>{
 const guest={profileId:null,paymentSessionId:sessionId};
 const pending={profileId:null,sessionId,input,method:'BANK_BRANCH',phase:'bank'};
 const raw=JSON.stringify(pending);
 assert.deepEqual(parsePendingGiftTax(raw,guest),pending);
 assert.equal(parsePendingGiftTax(raw,{...guest,paymentSessionId:id}),null);
 assert.equal(parsePendingGiftTax(raw,{profileId:'user1',paymentSessionId:sessionId}),null);
 assert.equal(parsePendingGiftTax(JSON.stringify({...pending,method:'BKASH'}),guest),null);
 assert.equal(parsePendingGiftTax(JSON.stringify({...pending,phase:'unknown'}),guest),null);
 const donor=giftTaxStoryInput({...input,declaredRole:'donor',payer:{...input.payer!,tin:input.donor.tin}},'BKASH',sessionId,null);
 const facilitator=giftTaxStoryInput({...input,declaredRole:'facilitator',payer:{...input.payer!,tin:'333333333333'}},'BANK_BRANCH',sessionId,null);
 assert.equal(donor.details.payerMode,'SELF');assert.equal(facilitator.details.payerMode,'OTHER');
 for(const story of [donor,facilitator]){
  assert.equal(story.details.taxpayerTin,input.donor.tin);
  assert.equal('payerId' in story.details,false);
  assert.deepEqual(story.details.lines,(story.details.receiptSnapshot as {items:unknown}).items);
 }
});
