import test from 'node:test';
import assert from 'node:assert/strict';
import {createDisconnectedDemoRepository,type DemoActor,type DemoLocalIntent} from '../src/services/disconnectedDemoRepository';
function setup(){
  const data=new Map<string,string>();let actor:DemoActor|null={kind:'account',id:'user1'},serial=0;
  const storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);}};
  const open=(enabled=true)=>createDisconnectedDemoRepository(storage,()=>actor,enabled,()=> '2026-12-02T00:00:00Z',()=> 'demo-'+(++serial));
  return {data,open,setActor:(a:DemoActor|null)=>{actor=a;}};
}
const intent:DemoLocalIntent={idempotencyKey:'review-1',reference:'SIM-TEST-1',service:'INCOME_TAX',allocations:[
  {id:'a',recipient:'user2',headId:1,economicCode:'64',assessmentYear:'2026-27',amountMinor:100,zone:null,circle:null,range:null},
  {id:'b',recipient:'user3',headId:2,economicCode:'50',assessmentYear:'2026-27',amountMinor:200,zone:null,circle:null,range:null}
]};
test('explicit mode only, no inferred auth or unauthorized actor',()=>{
  const f=setup();assert.throws(()=>f.open(false).begin(intent,'SIMULATED'));
  f.setActor(null);assert.throws(()=>f.open().payerHistory());assert.equal(f.data.size,0);
});
test('idempotent exact retry, immutable payload, failure then method retry and completion',()=>{
  const f=setup(),r=f.open(),p=r.begin(intent,'BANK');
  assert.equal(f.open().begin(intent,'BANK').id,p.id);
  assert.throws(()=>r.begin({...intent,reference:'SIM-CHANGED'},'BANK'),/conflict/);
  r.transition(p.id,'FAILED');r.transition(p.id,'INITIATED','CARD');
  const done=r.transition(p.id,'COMPLETED');
  assert.equal(done.totalMinor,300);assert.equal(done.method,'CARD');
  assert.equal(f.open().transition(p.id,'COMPLETED').id,p.id);
  assert.equal(f.open().payerHistory().length,1);
  assert.throws(()=>r.transition(p.id,'FAILED'));
});
test('recipient readback exposes only owned allocations and amount; failed or initiated excluded',()=>{
  const f=setup(),r=f.open(),p=r.begin(intent,'CARD');
  f.setActor({kind:'account',id:'user2'});assert.deepEqual(r.receivedHistory(),[]);assert.throws(()=>r.transition(p.id,'COMPLETED'));
  f.setActor({kind:'account',id:'user1'});r.transition(p.id,'COMPLETED');
  f.setActor({kind:'account',id:'user2'});const [received]=f.open().receivedHistory();
  assert.equal(received.totalMinor,100);assert.deepEqual(received.allocations.map(a=>a.id),['a']);
  assert.deepEqual(r.payerHistory(),[]);
  f.setActor({kind:'account',id:'user3'});assert.equal(f.open().receivedHistory()[0].totalMinor,200);
  f.setActor({kind:'account',id:'user4'});assert.deepEqual(r.receivedHistory(),[]);
});
test('dismiss and read are independent, persistent and account scoped; case exact allocation only',()=>{
  const f=setup(),r=f.open(),p=r.begin(intent,'CARD');r.transition(p.id,'COMPLETED');
  f.setActor({kind:'account',id:'user2'});const [notice]=r.notices();
  assert.equal(notice.transaction.totalMinor,100);
  r.setNoticeState(notice.eventId,{isDismissed:true});assert.equal(f.open().notices()[0].isRead,false);
  r.setNoticeState(notice.eventId,{isRead:true});r.setNoticeState(notice.eventId,{isRead:false});
  assert.equal(f.open().notices()[0].isDismissed,true);
  const c={transactionId:p.id,allocationId:'a',kind:'UNSOLICITED_PAYMENT_REPORT' as const,reasonCode:'UNKNOWN_PAYMENT',note:''};
  const record=r.submitCase(c);assert.equal(f.open().submitCase(c).id,record.id);assert.equal(r.cases().length,1);
  assert.throws(()=>r.submitCase({...c,allocationId:'b'}));
  f.setActor({kind:'account',id:'user3'});assert.throws(()=>r.setNoticeState(notice.eventId,{isRead:true}));
  assert.deepEqual(r.cases(),[]);assert.throws(()=>r.submitCase(c));
});
test('recipient cases keep exact event and details, retry idempotently, and persist read acknowledgement',()=>{
  const f=setup(),r=f.open(),p=r.begin(intent,'CARD');r.transition(p.id,'COMPLETED');
  f.setActor({kind:'account',id:'user2'});
  const eventId=p.id+':a';
  const input={transactionId:p.id,allocationId:'a',kind:'CORRECTION_REVIEW' as const,
    reasonCode:'CORRECTION_REVIEW',note:'Correct the assessment year for this payment.',
    requestKey:'correction-request-1',recipientEventId:eventId,
    details:{currentAY:'2026-27',proposedAY:'2027-28',allocationIndex:0}};
  const first=r.submitCase(input);
  assert.equal(first.recipientEventId,eventId);
  assert.deepEqual(first.details,input.details);
  assert.throws(()=>r.submitCase({...input,note:'Call me at 01712345678 for this correction.'}),/Invalid demo case/);
  assert.throws(()=>r.submitCase({...input,details:{...input.details,contact:'person@example.invalid'}}),/Invalid demo case/);
  assert.equal(r.submitCase(input).id,first.id);
  assert.throws(()=>r.submitCase({...input,note:'Changed request payload is rejected.'}),/idempotency conflict/);
  r.setCaseRead(first.id,true);
  const read=r.cases()[0];assert.equal(read.isRead,true);assert.equal(read.acknowledgedAt,'2026-12-02T00:00:00Z');
  r.setCaseRead(first.id,false);
  assert.equal(r.cases()[0].isRead,false);assert.equal(r.cases()[0].acknowledgedAt,null);
  f.setActor({kind:'account',id:'user3'});
  assert.deepEqual(r.cases(),[]);assert.throws(()=>r.setCaseRead(first.id,true));
});
test('guest is never automatically claimed on login and unknown passenger has no recipient account',()=>{
  const f=setup();f.setActor({kind:'guest',id:'guest-session-1'});const r=f.open();
  const p=r.begin({...intent,service:'TRAVEL_TAX',allocations:[{...intent.allocations[0],recipient:null}]},'CARD');
  r.transition(p.id,'COMPLETED');assert.equal(r.payerHistory().length,1);assert.throws(()=>r.receivedHistory());
  f.setActor({kind:'account',id:'user1'});assert.deepEqual(r.payerHistory(),[]);assert.deepEqual(r.receivedHistory(),[]);
});
test('reject malformed data without clearing or overwriting and reject invalid allocations',()=>{
  const f=setup(),r=f.open();assert.throws(()=>r.begin({...intent,allocations:[{...intent.allocations[0],amountMinor:0}]},'CARD'));
  const p=r.begin(intent,'CARD');assert.ok(p.id);
  const key=[...f.data.keys()][0];f.data.set(key,'{broken');
  assert.throws(()=>r.payerHistory(),/could not be verified/);assert.equal(f.data.get(key),'{broken');
});


test('notice timestamps persist across reload, remain independent, and are idempotent',()=>{
  const data=new Map<string,string>();let actor:DemoActor={kind:'account',id:'user1'},serial=0;
  let now='2026-12-02T01:00:00Z';
  const open=()=>createDisconnectedDemoRepository({getItem:k=>data.get(k)??null,setItem:(k,v)=>{data.set(k,v);}},()=>actor,true,()=>now,()=> 'demo-'+(++serial));
  const tx=open().begin(intent,'CARD');open().transition(tx.id,'COMPLETED');actor={kind:'account',id:'user2'};
  const [notice]=open().notices();assert.equal(notice.acknowledgedAt,null);assert.equal(notice.dismissedAt,null);
  now='2026-12-02T01:01:00Z';open().setNoticeState(notice.eventId,{isRead:true});
  now='2026-12-02T01:02:00Z';open().setNoticeState(notice.eventId,{isDismissed:true});
  now='2026-12-02T01:03:00Z';open().setNoticeState(notice.eventId,{isRead:true,isDismissed:true});
  assert.equal(open().notices()[0].acknowledgedAt,'2026-12-02T01:01:00Z');
  assert.equal(open().notices()[0].dismissedAt,'2026-12-02T01:02:00Z');
  open().setNoticeState(notice.eventId,{isRead:false});assert.equal(open().notices()[0].acknowledgedAt,null);
  assert.equal(open().notices()[0].dismissedAt,'2026-12-02T01:02:00Z');
  open().setNoticeState(notice.eventId,{isRead:true,isDismissed:false});
  assert.equal(open().notices()[0].acknowledgedAt,now);assert.equal(open().notices()[0].dismissedAt,null);
  actor={kind:'account',id:'user3'};assert.equal(open().notices()[0].acknowledgedAt,null);assert.throws(()=>open().setNoticeState(notice.eventId,{isRead:false}));
});

test('legacy boolean-only notice records are preserved without inventing timestamps',()=>{
  const f=setup(),r=f.open(),p=r.begin(intent,'CARD');r.transition(p.id,'COMPLETED');f.setActor({kind:'account',id:'user2'});
  const eventId=r.notices()[0].eventId;r.setNoticeState(eventId,{isRead:true,isDismissed:true});
  const key=[...f.data.keys()][0],legacy=JSON.parse(f.data.get(key)!);delete legacy.notices[0].acknowledgedAt;delete legacy.notices[0].dismissedAt;f.data.set(key,JSON.stringify(legacy));
  assert.equal(f.open().notices()[0].isRead,true);assert.equal(f.open().notices()[0].acknowledgedAt,null);
  r.setNoticeState(eventId,{isRead:true});assert.equal(r.notices()[0].acknowledgedAt,null);
  r.setNoticeState(eventId,{isRead:false});r.setNoticeState(eventId,{isRead:true});assert.equal(r.notices()[0].acknowledgedAt,'2026-12-02T00:00:00Z');
  assert.equal(r.notices()[0].isDismissed,true);assert.equal(r.notices()[0].dismissedAt,null);
});
