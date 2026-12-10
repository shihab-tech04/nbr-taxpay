import {makeSingleRecipientSnapshot,singleRecipientReadbackMatches} from '../src/contracts/singleRecipientPaymentIdentity';
import assert from 'node:assert/strict';
import test from 'node:test';
import {giftTaxStoryInput,giftTaxDisconnectedIntent,recordGiftTaxDisconnectedAttempt,parsePendingGiftTax} from '../src/services/giftTaxSimulationPersistence';
import {createDisconnectedDemoRepository,type DemoActor} from '../src/services/disconnectedDemoRepository';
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

test('disconnected Gift Tax uses the shared fixture allocation and records payer and donor projections idempotently',()=>{
 let actor:DemoActor={kind:'account',id:'user2'};
 const values=new Map<string,string>();
 const storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);}};
 const repository=createDisconnectedDemoRepository(storage,()=>actor,true,
  ()=>'2026-12-02T00:00:00.000Z',()=> 'gift-tax-transaction-1');
 const intent=giftTaxDisconnectedIntent(input);
 assert.equal(intent.service,'GIFT_TAX');
 assert.equal(intent.allocations[0].recipient,'user1');
 assert.equal(intent.allocations[0].assessmentYear,'2025-26');
 assert.equal(intent.allocations[0].zone,'Taxes Zone 1');
 assert.equal(intent.allocations[0].circle,'circle-1');
 assert.equal(intent.allocations[0].range,'Range-1');
 const saved=recordGiftTaxDisconnectedAttempt(repository,input,'BKASH','COMPLETED',sessionId,'user2');
 assert.equal(saved.payer.kind,'account');
 if(saved.payer.kind==='account')assert.equal(saved.payer.id,'user2');
 assert.equal(repository.payerHistory().length,1);
 const transactionId=saved.id;
 const replay=recordGiftTaxDisconnectedAttempt(repository,input,'BKASH','COMPLETED',sessionId,'user2');
 assert.equal(replay.id,transactionId);
 assert.equal(repository.payerHistory().length,1);
 actor={kind:'account',id:'user1'};
 assert.equal(repository.receivedHistory().length,1);
 const notices=repository.notices();
 assert.equal(notices.length,1);
 assert.equal(notices[0].allocation.amountMinor,input.estimatedTaxMinor);
 repository.setNoticeState(notices[0].eventId,{isRead:true});
 assert.equal(repository.notices()[0].isRead,true);
});

test('disconnected Gift Tax guest payments stay guest-owned and do not notify an unrelated payer account',()=>{
 let actor:DemoActor={kind:'guest',id:sessionId};
 const values=new Map<string,string>();
 const storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);}};
 const repository=createDisconnectedDemoRepository(storage,()=>actor,true,
  ()=>'2026-12-02T00:00:00.000Z',()=> 'guest-gift-tax-transaction-1');
 const saved=recordGiftTaxDisconnectedAttempt(repository,input,'NAGAD','COMPLETED',sessionId,null);
 assert.deepEqual(saved.payer,{kind:'guest',id:sessionId});
 actor={kind:'account',id:'user1'};
 assert.equal(repository.payerHistory().length,0);
 assert.equal(repository.receivedHistory().length,1);
 assert.equal(repository.notices().length,1);
});

test('disconnected Gift Tax failures and bank cancellations never create completed donor notices; failed intent can retry once',()=>{
 let actor:DemoActor={kind:'account',id:'user2'};
 const values=new Map<string,string>();
 const storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value);}};
 let nextId=0;
 const repository=createDisconnectedDemoRepository(storage,()=>actor,true,
  ()=>'2026-12-02T00:00:00.000Z',()=>`gift-tax-attempt-${++nextId}`);
 const failed=recordGiftTaxDisconnectedAttempt(repository,input,'BKASH','FAILED',sessionId,'user2');
 assert.equal(failed.status,'FAILED');
 actor={kind:'account',id:'user1'};
 assert.equal(repository.receivedHistory().length,0);
 assert.equal(repository.notices().length,0);
 actor={kind:'account',id:'user2'};
 const completed=recordGiftTaxDisconnectedAttempt(repository,input,'NAGAD','COMPLETED',sessionId,'user2');
 assert.equal(completed.id,failed.id);
 assert.equal(completed.status,'COMPLETED');
 assert.equal(repository.payerHistory().length,1);

 const bankInput={...input,idempotencyKey:'00000000-0000-4000-8000-000000000199'};
 const started=recordGiftTaxDisconnectedAttempt(repository,bankInput,'BANK_BRANCH','INITIATED',sessionId,'user2');
 const cancelled=recordGiftTaxDisconnectedAttempt(repository,bankInput,'BANK_BRANCH','CANCELLED',sessionId,'user2');
 assert.equal(cancelled.id,started.id);
 assert.equal(cancelled.status,'CANCELLED');
 actor={kind:'account',id:'user1'};
 assert.equal(repository.receivedHistory().length,1);
 assert.equal(repository.notices().length,1);
});

test('unknown Gift Tax donor TINs keep jurisdiction and recipient projection unavailable',()=>{
 const unknown={...input,donor:{...input.donor,tin:'999999999998'},donorJurisdiction:{
  zone:null,circle:null,range:null,source:'UNAVAILABLE' as const,
 }};
 const allocation=giftTaxDisconnectedIntent(unknown).allocations[0];
 assert.equal(allocation.recipient,null);
 assert.equal(allocation.zone,null);
 assert.equal(allocation.circle,null);
 assert.equal(allocation.range,null);
});

test('new Gift Tax records donor jurisdiction, not facilitator jurisdiction, on exact source and receipt',()=>{
 const snapshot=makeSingleRecipientSnapshot(input.donor.tin,input.donor.name);
 const versioned={...input,recipientIdentitySnapshot:snapshot};
 const story=giftTaxStoryInput(versioned,'BKASH',sessionId,'user2');
 const scoped=bindPreviewStoryPayer(story,{profileId:'user2',paymentSessionId:sessionId});
 assert.equal(scoped.details.payerMode,'OTHER');
 assert.equal(scoped.details.taxpayerTin,input.donor.tin);
 assert.equal(scoped.details.taxRange,'Range-1');
 assert.equal(singleRecipientReadbackMatches(scoped.details,scoped.details),true);
 assert.deepEqual(giftTaxStoryInput(versioned,'BKASH',sessionId,'user2'),story);
 const receipt=makeConfirmedReceipt({id,service:'GIFT_TAX',amountMinor:scoped.amountMinor,status:'SIMULATED_SUCCESS',createdAt:'2026-11-24T06:00:00Z',details:scoped.details});
 assert.equal(receipt.taxRange,'Range-1');
 assert.equal(receipt.allocationItems?.[0].taxCircle,'circle-1');
 assert.equal(receipt.allocationItems?.[0].taxRange,'Range-1');
 assert.equal(giftTaxDisconnectedIntent(versioned).allocations[0].range,'Range-1');
 assert.throws(()=>giftTaxStoryInput({...versioned,recipientIdentitySnapshot:makeSingleRecipientSnapshot('222222222222','User 2')},'BKASH',sessionId,'user2'));
 const legacy=giftTaxStoryInput(input,'BKASH',sessionId,'user2');
 assert.equal(Object.hasOwn(legacy.details,'recipientIdentitySnapshot'),false);
});
