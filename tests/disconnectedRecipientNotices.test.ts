import test from 'node:test';
import assert from 'node:assert/strict';
import {createDisconnectedDemoRepository,type DemoActor} from '../src/services/disconnectedDemoRepository';
import {buildDisconnectedRecipientCorrectionSelection,decodeDisconnectedRecipientCorrectionNote,
  disconnectedRecipientCaseRequestKey,encodeDisconnectedRecipientCorrectionNote,projectDisconnectedRecipientCases,
  projectDisconnectedRecipientNotice} from '../src/services/disconnectedRecipientNotices';
import type {ReceivedPaymentCaseIntent} from '../src/services/receivedPaymentCaseIntent';
import {groupReceivedPaymentNotificationCards} from '../src/services/receivedPaymentNotificationCards';
import {V11_PAYMENT_OPTIONS} from '../src/data/v11PaymentOptions';

test('local recipient projection uses shared repository, exact allocation, independent dismissal and read state',()=>{
  const store=new Map<string,string>();
  let actor:DemoActor={kind:'account',id:'user1'};
  let now='2026-12-02T08:00:00.000Z';
  const repo=()=>createDisconnectedDemoRepository({getItem:k=>store.get(k)??null,setItem:(k,v)=>{store.set(k,v);}},()=>actor,true,()=>now);
  const head=V11_PAYMENT_OPTIONS[0];
  const allocation=(id:string,recipient:'user2'|'user3',amountMinor:number)=>({id,recipient,headId:head.id,economicCode:head.economicCode,assessmentYear:'2026-27',amountMinor,zone:null,circle:null,range:null});
  const tx=repo().begin({idempotencyKey:'recipient-projection-test',reference:'DEMO-RECIPIENT-01',service:'INCOME_TAX',allocations:[allocation('a','user2',700),allocation('b','user3',900)]},'BKASH');
  repo().transition(tx.id,'COMPLETED');
  actor={kind:'account',id:'user2'};
  const notices=repo().notices();
  assert.equal(notices.length,1);
  const project=()=>repo().notices().map(n=>projectDisconnectedRecipientNotice('user2',n));
  const [row]=project();
  assert.equal(row.amountMinor,700);
  assert.equal(row.allocationId,'a');
  assert.equal(row.serviceCode,head.category);
  assert.equal(row.isRead,false);
  assert.equal(row.acknowledgedAt,null);
  assert.equal(row.dismissedAt,null);
  const stamped={...notices[0],isRead:true,isDismissed:true,
    acknowledgedAt:'2026-12-02T08:00:00.000Z',dismissedAt:'2026-12-02T08:05:00.000Z'};
  const projected=projectDisconnectedRecipientNotice('user2',stamped);
  assert.equal(projected.acknowledgedAt,'2026-12-02T08:00:00.000Z');
  assert.equal(projected.dismissedAt,'2026-12-02T08:05:00.000Z');
  assert.equal(projectDisconnectedRecipientNotice('user2',{...stamped,isRead:false}).acknowledgedAt,null);
  assert.equal(projectDisconnectedRecipientNotice('user2',{...stamped,isDismissed:false}).dismissedAt,null);
  assert.equal(groupReceivedPaymentNotificationCards(project())[0].amountMinor,700n);
  assert.throws(()=>projectDisconnectedRecipientNotice('user3',notices[0]));
  now='2026-12-02T08:05:00.000Z';
  repo().setNoticeState(row.eventId,{isDismissed:true});
  const dismissedNotice=project()[0];
  const dismissedAt=dismissedNotice.dismissedAt;
  assert.equal(dismissedNotice.isRead,false);
  assert.equal(dismissedNotice.acknowledgedAt,null);
  assert.equal(typeof dismissedAt,'string');
  assert.equal(dismissedAt,now);
  assert.equal(groupReceivedPaymentNotificationCards(project()).length,0);
  now='2026-12-02T08:10:00.000Z';
  repo().setNoticeState(row.eventId,{isRead:true});
  const readNotice=project()[0];
  assert.equal(readNotice.isRead,true);
  assert.equal(typeof readNotice.acknowledgedAt,'string');
  assert.equal(readNotice.acknowledgedAt,now);
  assert.equal(readNotice.dismissedAt,dismissedAt);
  now='2026-12-02T08:15:00.000Z';
  repo().setNoticeState(row.eventId,{isRead:false});
  const unreadNotice=project()[0];
  assert.equal(unreadNotice.isDismissed,true);
  assert.equal(unreadNotice.acknowledgedAt,null);
  assert.equal(unreadNotice.dismissedAt,dismissedAt);
  repo().setNoticeState(row.eventId,{isDismissed:false});
  const restored=project()[0];
  assert.equal(restored.isDismissed,false);
  assert.equal(restored.dismissedAt,null);
  assert.equal(restored.isRead,false);
  actor={kind:'account',id:'user3'};
  assert.throws(()=>repo().setNoticeState(row.eventId,{isRead:true}));
});

test('legacy version 1 notice rows without timestamps migrate without inventing history',()=>{
  const store=new Map<string,string>();
  let actor:DemoActor={kind:'account',id:'user1'};
  let tick=0;
  const repo=()=>createDisconnectedDemoRepository({getItem:k=>store.get(k)??null,setItem:(k,v)=>{store.set(k,v);}},()=>actor,true,
    ()=>new Date(Date.UTC(2026,11,2,9,tick++)).toISOString());
  const head=V11_PAYMENT_OPTIONS[0];
  const tx=repo().begin({idempotencyKey:'legacy-recipient-state',reference:'LEGACY-RECIPIENT-01',service:'INCOME_TAX',
    allocations:[{id:'legacy-allocation',recipient:'user2',headId:head.id,economicCode:head.economicCode,
      assessmentYear:'2026-27',amountMinor:700,zone:null,circle:null,range:null}]},'BKASH');
  repo().transition(tx.id,'COMPLETED');
  actor={kind:'account',id:'user2'};
  const [notice]=repo().notices();
  repo().setNoticeState(notice.eventId,{isDismissed:true});
  const stored=JSON.parse(store.get('sohojkor.disconnected-demo-repository.v1')!);
  delete stored.notices[0].acknowledgedAt;
  delete stored.notices[0].dismissedAt;
  store.set('sohojkor.disconnected-demo-repository.v1',JSON.stringify(stored));
  const legacy=repo().notices()[0];
  assert.equal(legacy.isDismissed,true);
  assert.equal(legacy.dismissedAt,null);
  assert.equal(legacy.acknowledgedAt,null);
  repo().setNoticeState(notice.eventId,{isRead:true});
  const updated=repo().notices()[0];
  assert.equal(typeof updated.acknowledgedAt,'string');
  assert.equal(updated.dismissedAt,null);
});

test('disconnected correction selection and saved case retain the exact recipient allocation and form details',()=>{
  const store=new Map<string,string>();
  let actor:DemoActor={kind:'account',id:'user1'};
  const repo=()=>createDisconnectedDemoRepository({getItem:k=>store.get(k)??null,setItem:(k,v)=>{store.set(k,v);}},()=>actor,true,
    ()=>'2026-12-02T08:00:00.000Z',()=> '00000000-0000-4000-8000-000000009911');
  const head=V11_PAYMENT_OPTIONS[0];
  const allocation={id:'ws04-recipient-allocation-01',recipient:'user2' as const,headId:head.id,economicCode:head.economicCode,
    assessmentYear:'2026-27',amountMinor:12345,zone:'Zone 7',circle:'Circle 11',range:'Range 4'};
  const tx=repo().begin({idempotencyKey:'ws04-correction-selection',reference:'WS04-RECIPIENT-001',
    service:'INCOME_TAX',allocations:[allocation]},'BKASH');
  repo().transition(tx.id,'COMPLETED');
  actor={kind:'account',id:'user2'};
  const [notice]=repo().notices();
  const intent:ReceivedPaymentCaseIntent={eventId:notice.eventId,originalReference:tx.reference,
    targetAllocationId:allocation.id,caseKind:'CORRECTION_REVIEW',createdAt:Date.now(),source:'local-demo'};
  const selection=buildDisconnectedRecipientCorrectionSelection('user2',intent,notice);
  assert.ok(selection);
  assert.equal(selection.eventId,notice.eventId);
  assert.equal(selection.allocationId,allocation.id);
  assert.equal(selection.receipt.challanNo,tx.reference);
  assert.equal(selection.receipt.taxCircle,'Circle 11');
  assert.equal(selection.receipt.taxZone,'Zone 7');
  assert.equal(selection.receipt.allocationItems?.length,1);
  assert.equal(selection.receipt.allocationItems?.[0].allocationId,allocation.id);
  assert.equal(selection.receipt.allocationItems?.[0].taxCircle,'Circle 11');
  assert.equal(selection.receipt.allocationItems?.[0].taxZone,'Zone 7');
  assert.equal(selection.receipt.allocationItems?.[0].taxRange,'Range 4');
  assert.equal(selection.receipt.allocationItems?.[0].assessmentYear,'2026-27');
  assert.equal(selection.receipt.allocationItems?.[0].economicCode,head.economicCode);
  const details={proposedAY:'2025-26',proposedCircle:'Circle 42',proposedHeadCode:'9999999'};
  const reason='Please correct the assessment year and circle for this allocation.';
  const requestKey=disconnectedRecipientCaseRequestKey('user2',intent);
  assert.equal(requestKey,disconnectedRecipientCaseRequestKey('user2',{...intent}));
  assert.notEqual(requestKey,disconnectedRecipientCaseRequestKey('user2',{...intent,caseKind:'UNSOLICITED_PAYMENT_REPORT'}));
  const encoded=encodeDisconnectedRecipientCorrectionNote(requestKey,reason,details);
  assert.ok(Array.from(encoded).length<=450);
  assert.deepEqual(decodeDisconnectedRecipientCorrectionNote(encoded),{version:1,requestKey,reason,details});
  const input={transactionId:tx.id,allocationId:allocation.id,kind:'CORRECTION_REVIEW' as const,
    reasonCode:'RECIPIENT-CORRECTION',note:encoded};
  const saved=repo().submitCase(input);
  const retry=repo().submitCase(input);
  assert.equal(retry.id,saved.id);
  assert.equal(decodeDisconnectedRecipientCorrectionNote(retry.note)?.reason,reason);
  assert.throws(()=>repo().submitCase({...input,note:encodeDisconnectedRecipientCorrectionNote(requestKey,'Changed reason for same case.',details)}),
    /already submitted/);
  actor={kind:'account',id:'user3'};
  assert.throws(()=>buildDisconnectedRecipientCorrectionSelection('user3',intent,notice));
});

test('case projection accepts both legacy note envelopes and structured repository records',()=>{
  const store=new Map<string,string>();
  let actor:DemoActor={kind:'account',id:'user1'};
  const repo=()=>createDisconnectedDemoRepository({getItem:k=>store.get(k)??null,setItem:(k,v)=>{store.set(k,v);}},()=>actor,true,
    ()=>'2026-12-02T10:00:00.000Z',()=> '00000000-0000-4000-8000-000000009912');
  const head=V11_PAYMENT_OPTIONS[0];
  const allocation={id:'case-adapter-allocation',recipient:'user2' as const,headId:head.id,economicCode:head.economicCode,
    assessmentYear:'2026-27',amountMinor:2500,zone:null,circle:null,range:null};
  const tx=repo().begin({idempotencyKey:'case-adapter-representations',reference:'CASE-ADAPTER-01',service:'INCOME_TAX',
    allocations:[allocation]},'BKASH');
  repo().transition(tx.id,'COMPLETED');
  actor={kind:'account',id:'user2'};
  const notice=repo().notices()[0];
  const requestKey='recipient-0123456789abcdef';
  const reason='Please correct this recorded payment allocation.';
  const details={proposedAY:'2025-26',proposedCircle:'Circle 42',proposedHeadCode:'9999999'};
  const legacyNote=encodeDisconnectedRecipientCorrectionNote(requestKey,reason,details);
  const saved=repo().submitCase({transactionId:tx.id,allocationId:allocation.id,kind:'CORRECTION_REVIEW',
    reasonCode:'RECIPIENT-CORRECTION',note:legacyNote});
  const legacy=projectDisconnectedRecipientCases('user2',[notice],[saved])[0];
  assert.equal(legacy.reason,reason);
  assert.equal(legacy.proposedAY,details.proposedAY);
  assert.equal(legacy.proposedCircle,details.proposedCircle);
  assert.equal(legacy.proposedHeadCode,details.proposedHeadCode);
  const structured={...saved,note:reason,requestKey,recipientEventId:notice.eventId,details};
  const current=projectDisconnectedRecipientCases('user2',[notice],[structured])[0];
  assert.equal(current.reason,reason);
  assert.equal(current.recipientEventId,notice.eventId);
  assert.equal(current.proposedAY,details.proposedAY);
  assert.equal(current.proposedCircle,details.proposedCircle);
  assert.equal(current.proposedHeadCode,details.proposedHeadCode);
  assert.throws(()=>projectDisconnectedRecipientCases('user3',[notice],[structured]),/owner mismatch/);
});
