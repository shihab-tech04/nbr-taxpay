import assert from 'node:assert/strict';
import {localSupabaseEndpoints} from './localSupabaseEndpoints.mjs';
const {origin}=localSupabaseEndpoints();
const key=process.env.TAXPAY_LOCAL_SUPABASE_ANON_KEY;
if(!key)throw Error('Local synthetic API key required');
const endpoint=origin+'/functions/v1/taxpay-guest-beneficiaries';
async function request(action,body={},capability,expectedStatus=200){
  const response=await fetch(endpoint,{method:'POST',headers:{apikey:key,origin:'http://127.0.0.1:4173','content-type':'application/json',...(capability?{'x-taxpay-guest-capability':capability}:{})},body:JSON.stringify({action,...body}),signal:AbortSignal.timeout(15000)});
  const result=await response.json();
  assert.equal(response.status,expectedStatus,'Unexpected '+action+' HTTP status');
  assert.equal(result.success,expectedStatus===200,'Unexpected '+action+' result');
  return result.data;
}
const login=async id=>{
  const session=await request('demo-login',{userId:id,password:id});
  assert.equal(session.profileId,id);
  assert.match(session.capability,/^[A-Za-z0-9_-]{43}$/);
  return session.capability;
};
const [a,b,payer]=await Promise.all(['user2','user3','user1'].map(login));
const feed=await request('received-notices-list',{offset:0,limit:100},a);
const fixture=feed.items.find(row=>row.allocationId==='recipient-cert-fixture-2');
assert.ok(fixture,'Disposable fixture must exist in actual owner feed');
const paymentId=fixture.paymentId;
const cert=cap=>request('received-payment-certificate',{paymentId},cap);
const [first,second]=await Promise.all([cert(a),cert(b)]);
assert.equal(first.paymentTransactionId,paymentId);
assert.equal(second.paymentTransactionId,paymentId);
assert.equal(first.totalAmount,15);
assert.equal(second.totalAmount,35);
assert.deepEqual(first.allocationItems.map(row=>row.allocationId),['recipient-cert-fixture-2']);
assert.deepEqual(second.allocationItems.map(row=>row.allocationId),['recipient-cert-fixture-3']);
assert.equal(first.allocationItems[0].taxpayerTin,'222222222222');
assert.equal(second.allocationItems[0].taxpayerTin,'333333333333');
for(const document of [first,second]){
 for(const field of ['receiptEmail','receiptMobile','paymentRemarks','reusableAccountingLines'])assert.equal(Object.hasOwn(document,field),false);
}
await request('received-payment-certificate',{paymentId},payer,404);
// The SQL fixture already dismissed this event and marked it unread again.
const statePage=await request('received-notice-state-list',{offset:0,limit:100},a);
const saved=statePage.items.find(row=>row.eventId===fixture.eventId);
assert.equal(saved?.isRead,false);
assert.equal(saved?.isDismissed,true);
assert.ok(Number.isFinite(Date.parse(saved.dismissedAt)));
const change=(action,cap=a,id=fixture.eventId)=>request('received-notice-state-'+action,{eventId:id},cap);
const dismissed=await change('dismiss');
assert.equal(dismissed.isRead,false,'Closing a popup must not read the register');
assert.equal(dismissed.isDismissed,true);
assert.equal(dismissed.dismissedAt,saved.dismissedAt,'Repeated close is idempotent');
const readState=await change('mark-read');
assert.equal(readState.isRead,true);
assert.ok(Number.isFinite(Date.parse(readState.acknowledgedAt)));
assert.equal(readState.dismissedAt,saved.dismissedAt);
const unreadState=await change('mark-unread');
assert.equal(unreadState.isRead,false);
assert.equal(unreadState.acknowledgedAt,null);
assert.equal(unreadState.isDismissed,true,'Mark unread must not reopen popup');
const refreshed=await request('received-notice-state-list',{offset:0,limit:100},a);
assert.equal(refreshed.items.find(row=>row.eventId===fixture.eventId)?.isDismissed,true);
assert.equal(refreshed.items.find(row=>row.eventId===fixture.eventId)?.isRead,false);
await request('received-notice-state-dismiss',{eventId:fixture.eventId},payer,404);
await request('received-notice-state-mark-unread',{eventId:fixture.eventId},b,404);
await request('received-notice-state-dismiss',{},a,400);
await request('received-notices-ack',{eventId:fixture.eventId},a);
const after=await cert(a);
assert.deepEqual(after,first,'Acknowledgement must not remove a scoped allocation');
const other=await request('received-notices-unread',{offset:0,limit:100},b);
assert.ok(other.items.some(row=>row.paymentId===paymentId),'Read state must remain recipient-specific');
console.log('PASS real local Edge certificate retrieval, separate recipient allocations, payer denial, independent dismissal/read/unread persistence, cross-account state denial and private-field exclusion');
