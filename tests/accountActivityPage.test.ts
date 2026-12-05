import test from 'node:test';
import assert from 'node:assert/strict';
import {activityCursorFilter,buildActivityPage,ACTIVITY_PAGE_SIZE} from '../src/services/accountActivityPage';

const owner='00000000-0000-4000-8000-000000000001';
const stamp='2026-12-05T14:00:00.123456+00:00';
const row=(i:number)=>({id:'00000000-0000-4000-8000-'+String(i).padStart(12,'0'),
 owner_uid:owner,event_type:'PAGE_OPENED',route:'dashboard',occurred_at:stamp});
const safe=(type:string,route:string|null)=>type==='PAGE_OPENED'&&route==='dashboard';
test('owner activity cursor preserves sub-millisecond precision and uses UUID tie break',()=>{
 const cursor={occurredAt:stamp,id:row(2).id};
 assert.equal(activityCursorFilter(cursor),`occurred_at.lt.${stamp},and(occurred_at.eq.${stamp},id.lt.${cursor.id})`);
 assert.throws(()=>activityCursorFilter({...cursor,id:'x),owner_uid.neq.any'}));
 assert.throws(()=>activityCursorFilter({...cursor,occurredAt:stamp+',id.eq.any'}));
});
test('61 rows return exactly 60 and retain the final visible cursor; next page ends without duplication',()=>{
 const rows=Array.from({length:61},(_,i)=>row(61-i));
 const first=buildActivityPage(rows,owner,null,safe);
 assert.equal(first.rows.length,ACTIVITY_PAGE_SIZE);
 assert.deepEqual(first.nextCursor,{occurredAt:stamp,id:row(2).id});
 const last=buildActivityPage([row(1)],owner,first.nextCursor,safe);
 assert.deepEqual(last.rows,[row(1)]);
 assert.equal(last.nextCursor,null);
 assert.equal(buildActivityPage(rows.slice(0,60),owner,null,safe).nextCursor,null);
});
test('owner mismatch, duplicate, repeated cursor, invalid timestamp and unexpected event fail closed',()=>{
 for(const input of [[{...row(1),owner_uid:'other'}],[row(1),row(1)],[{...row(1),occurred_at:'bad'}],[{...row(1),event_type:'PAYMENT_CONFIRMED'}],null]){
   assert.throws(()=>buildActivityPage(input,owner,null,safe));
 }
 assert.throws(()=>buildActivityPage([row(2)],owner,{occurredAt:stamp,id:row(2).id},safe));
 assert.deepEqual(buildActivityPage([],owner,null,safe),{rows:[],nextCursor:null});
});

test('cursor rejects newer or unordered pages, including sub-millisecond differences and equivalent offsets',()=>{
 const newer={...row(1),occurred_at:'2026-12-05T14:00:00.123457+00:00'};
 const older={...row(9),occurred_at:'2026-12-05T20:00:00.123455+06:00'};
 const same={...row(1),occurred_at:'2026-12-05T20:00:00.123456+06:00'};
 const cursor={occurredAt:stamp,id:row(2).id};
 assert.throws(()=>buildActivityPage([newer],owner,cursor,safe));
 assert.throws(()=>buildActivityPage([row(1),row(2)],owner,null,safe));
 assert.throws(()=>buildActivityPage([older,same],owner,cursor,safe));
 assert.deepEqual(buildActivityPage([same,older],owner,cursor,safe).rows,[same,older]);
});
