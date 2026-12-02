import assert from 'node:assert/strict';
import test from 'node:test';
import {completedPreviewPaymentNotices,groupReceivedPaymentNotificationCards,visibleUnreadAcknowledgements} from '../src/services/receivedPaymentNotificationCards';
import type {StoredReceivedPaymentNotice} from '../src/services/demoReceivedPaymentNotices';

const row=(paymentId:string,index:number,extra:Partial<StoredReceivedPaymentNotice>={}):StoredReceivedPaymentNotice=>({
  paymentId,eventId:paymentId+':allocation:'+index,allocationId:'a'+index,
  recipientTin:null,serviceCode:'ADVANCE_TAX',headId:'1',assessmentYear:'2026-27',
  amountMinor:10000,receiptReference:null,createdAt:'2026-12-01T06:00:00Z',
  isRead:false,acknowledgedAt:null,payerName:'Facilitator',paymentStatus:'SIMULATED_SUCCESS',...extra
});
test('twenty allocations are one transaction; already-read allocations remain in its recipient total',()=>{
  const rows=Array.from({length:20},(_,i)=>row('p1',i,{isRead:i===0,acknowledgedAt:i===0?'2026-12-01T07:00:00Z':null}));
  const [card]=groupReceivedPaymentNotificationCards(rows);
  assert.equal(card.rows.length,20);
  assert.equal(card.amountMinor,200000n);
  assert.equal(card.unreadEventIds.length,19);
  assert.equal(card.completed,true);
});
test('separate transactions from one facilitator are never merged; 12 payments are retained',()=>{
  const cards=groupReceivedPaymentNotificationCards(Array.from({length:12},(_,i)=>row('p'+i,1)));
  assert.equal(cards.length,12);
  assert.equal(new Set(cards.map(c=>c.paymentId)).size,12);
});
test('mixed services and assessment years remain distinct within the same parent',()=>{
  const [card]=groupReceivedPaymentNotificationCards([row('p1',1),row('p1',2,{serviceCode:'SOURCE_TAX_DEPOSIT',assessmentYear:'2025-26'})]);
  assert.deepEqual(card.serviceCodes,['ADVANCE_TAX','SOURCE_TAX_DEPOSIT']);
  assert.deepEqual(card.assessmentYears,['2025-26','2026-27']);
});
test('exact duplicates do not inflate money; conflicting evidence is rejected',()=>{
  const a=row('p1',1);
  assert.equal(groupReceivedPaymentNotificationCards([a,{...a}])[0].amountMinor,10000n);
  assert.throws(()=>groupReceivedPaymentNotificationCards([a,{...a,amountMinor:1}]),/Conflicting/);
  assert.throws(()=>groupReceivedPaymentNotificationCards([a,{...a,paymentId:'p2'}]),/Conflicting/);
});
test('no unread card for fully read parent; pending or unknown status never claims completion',()=>{
  assert.deepEqual(groupReceivedPaymentNotificationCards([row('p1',1,{isRead:true,acknowledgedAt:'2026-12-01T07:00:00Z'})]),[]);
  assert.equal(groupReceivedPaymentNotificationCards([row('p1',1,{paymentStatus:undefined})])[0].completed,false);
  assert.equal(groupReceivedPaymentNotificationCards([row('p1',1,{paymentStatus:'SIMULATED_INITIATED'})])[0].completed,false);
});

test('preview popup accepts completed events only; initiated, failed, cancelled and unknown states stay out',()=>{
 const completed=row('p1',1);
 const candidates=[completed,
  row('p2',1,{paymentStatus:'SIMULATED_INITIATED'}),
  row('p3',1,{paymentStatus:undefined}),
  row('p4',1,{paymentStatus:'SIMULATED_FAILED' as never}),
  row('p5',1,{paymentStatus:'SIMULATED_CANCELLED' as never})];
 assert.deepEqual(completedPreviewPaymentNotices(candidates),[completed]);
});

test('dismiss only acknowledges rendered unread events, not background additions or already-read events',()=>{
 const original=groupReceivedPaymentNotificationCards([row('p1',1),row('p1',2),row('p2',1)]);
 const shown=original.flatMap(card=>card.unreadEventIds);
 const current=groupReceivedPaymentNotificationCards([row('p1',1,{isRead:true,acknowledgedAt:'2026-12-01T07:00:00Z'}),row('p1',2),row('p1',3),row('p2',1),row('p3',1)]);
 assert.deepEqual(visibleUnreadAcknowledgements(current,[...shown,shown[0],'unrelated']),['p1:allocation:2','p2:allocation:1']);
 assert.deepEqual(visibleUnreadAcknowledgements(current,[]),[]);
 assert.deepEqual(visibleUnreadAcknowledgements(current,current.flatMap(card=>card.unreadEventIds)),['p1:allocation:2','p1:allocation:3','p2:allocation:1','p3:allocation:1']);
});

test('independent popup dismissal is not equivalent to read state',()=>{
 const rows=[
   {...row('p1',1),isDismissed:true,dismissedAt:'2026-12-01T07:00:00Z'},
   {...row('p1',2,{isRead:true,acknowledgedAt:'2026-12-01T07:00:00Z'}),isDismissed:false,dismissedAt:null},
   {...row('p2',1),isDismissed:true,dismissedAt:'2026-12-01T07:00:00Z'}
 ];
 const cards=groupReceivedPaymentNotificationCards(rows);
 assert.equal(cards.length,1);
 assert.equal(cards[0].amountMinor,20000n);
 assert.deepEqual(cards[0].unreadEventIds,['p1:allocation:2']);
 assert.throws(()=>groupReceivedPaymentNotificationCards([rows[0],{...rows[0],isDismissed:false,dismissedAt:null}]),/Conflicting/);
});
