// Disposable local Edge -> real SQL only. No hosted writes or payment creation.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {localSupabaseEndpoints} from './localSupabaseEndpoints.mjs';

const {origin}=localSupabaseEndpoints();
const key=process.env.TAXPAY_LOCAL_SUPABASE_ANON_KEY;
const dsn=process.env.TAXPAY_LOCAL_PG_DSN;
assert.ok(process.env.TAXPAY_LOCAL_SUPABASE_URL && key && dsn, 'Explicit disposable credentials required');
const headers={apikey:key,origin:'http://127.0.0.1:4173','content-type':'application/json'};
const endpoint=origin+'/functions/v1/demo-story1-taxpay/corrections';
async function login(userId){
  const response=await fetch(origin+'/functions/v1/taxpay-guest-beneficiaries',{
    method:'POST',headers,body:JSON.stringify({action:'demo-login',userId,password:userId})
  });
  assert.equal(response.status,200);
  const token=(await response.json()).data?.capability;
  assert.match(token,/^[A-Za-z0-9_-]{43}$/);
  return token;
}
async function request(capability,body,status=200){
  const response=await fetch(endpoint,{
    method:body?'POST':'GET',
    headers:{...headers,...(capability?{'x-taxpay-guest-capability':capability}:{})},
    ...(body?{body:JSON.stringify(body)}:{})
  });
  assert.equal(response.status,status,'Historical correction Edge response status');
  const envelope=await response.json();
  if(status===200){assert.equal(envelope.success,true);return envelope.data;}
  assert.equal(envelope.success,false);
  return envelope.error;
}
const owner=await login('user1');
const other=await login('user2');
const input={paymentId:null,historicalReference:'DEMO-PAY-23-01',requestKey:randomUUID(),
  allocationIndex:null,allocationId:null,proposedAY:'2024-2025',proposedCircle:'',
  proposedHeadCode:'',reason:'Historical reference recovery '+randomUUID()};
assert.equal(await request(null,input,401),'PROFILE_CAPABILITY_REQUIRED');
assert.equal(await request(other,input,403),'CORRECTION_PAYMENT_UNAVAILABLE');
const saved=await request(owner,input);
assert.match(saved.id,/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const exact={id:saved.id,paymentId:null,originalReference:input.historicalReference,
  allocationIndex:null,allocationId:null,currentAY:'2023-2024',proposedAY:input.proposedAY,
  currentCircle:'',proposedCircle:'',currentHeadCode:'',proposedHeadCode:'',reason:input.reason,status:'RECORDED'};
function check(record){
  assert.ok(record,'Exact historical case missing');
  for(const [field,value] of Object.entries(exact)) assert.deepEqual(record[field],value,field);
}
check(saved);
check(await request(owner,input));
assert.equal(await request(owner,{...input,proposedAY:'2025-2026'},409),'CORRECTION_REQUEST_CONFLICT');
assert.equal(await request(owner,{...input,requestKey:randomUUID(),historicalReference:'DEMO-UNKNOWN-REF'},403),'CORRECTION_PAYMENT_UNAVAILABLE');
const renewed=await login('user1');
const history=await request(renewed);
const matches=history.filter(row=>row.id===saved.id);
assert.equal(matches.length,1,'Exactly one owner record after replay and reauthentication');
check(matches[0]);
assert.equal((await request(other)).some(row=>row.id===saved.id),false,'Other owner must not see historical case');
// The UUID was validated before inclusion; query the actual durable private row.
const sql=`select json_build_object('id',id,'paymentId',payment_id,'originalReference',original_reference,
 'allocationIndex',allocation_index,'allocationId',allocation_id,'currentAY',current_year,'proposedAY',proposed_year,
 'currentCircle',current_circle,'proposedCircle',proposed_circle,'currentHeadCode',current_head,'proposedHeadCode',proposed_head,
 'reason',reason,'status','RECORDED','owner',demo_id,'requestKey',request_key)
 from taxpay_guest_private.story_correction_requests where id='${saved.id}'::uuid;`;
const result=spawnSync('psql',['-X','-A','-t','-v','ON_ERROR_STOP=1',dsn,'-c',sql],{encoding:'utf8',timeout:12000});
assert.equal(result.status,0,'Local PostgreSQL readback failed');
const rows=result.stdout.trim().split(/\r?\n/).filter(Boolean);assert.equal(rows.length,1);
const row=JSON.parse(rows[0]);check(row);assert.equal(row.owner,'user1');assert.equal(row.requestKey,input.requestKey);
console.log('PASS: real local historical correction Edge + fresh login + exact SQL row + replay/conflict + cross-owner denial');
