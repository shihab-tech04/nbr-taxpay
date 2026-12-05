/**
 * R08/R14: actual source and Office Edge handlers, real separate disposable
 * Taxpayer/Office SQL, two source-origin configurations and separate keys.
 * Original and active source lanes must use independently initialized local PostgreSQL clusters.
 * No hosted network access or production credentials; existing role fixture.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
import {randomUUID,createHash,createHmac,webcrypto} from 'node:crypto';
import vm from 'node:vm';
import {transformSync} from 'esbuild';
const sourceDb=process.env.WS3_TAXPAYER_DB_URL,officeDb=process.env.WS3_OFFICE_DB_URL;
const originalDb=process.env.WS3_ORIGINAL_TAXPAYER_DB_URL;
const officeRoot=process.env.WS3_V7_OFFICE_SOURCE;
assert.ok(sourceDb&&originalDb&&officeDb&&officeRoot,'Three disposable databases and pinned Office source are required');
const databases=[sourceDb,originalDb,officeDb];
for(const url of databases)assert.ok(['127.0.0.1','localhost'].includes(new URL(url).hostname));
assert.equal(new Set(databases.map(url=>new URL(url).port)).size,3,'Source and Office ports must be independent');
const sourceDbFor=origin=>{assert.ok(['original','v2'].includes(origin));return origin==='original'?originalDb:sourceDb;};
const hosts={original:'eyqhoavnitkrajvyqvxn.supabase.co',v2:'gmuhitmaynfhipcvbvkh.supabase.co',office:'ihbtabrvmyiwikqqbhrf.supabase.co'};
const keys={original:'ab'.repeat(32),v2:'cd'.repeat(32)};
const maker='80000000-0000-4000-8000-000000000011';
const admin='a05f8fc6-a134-4a43-9b94-54881d858783';
const t=v=>"'"+String(v).replaceAll("'","''")+"'";
const j=v=>t(JSON.stringify(v))+'::jsonb';
const u=v=>t(v)+'::uuid';
function sql(url,query){
 const p=spawnSync('psql',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-d',url],{input:query,encoding:'utf8',timeout:60000,maxBuffer:4000000});
 if(p.status!==0)throw Error('Disposable report SQL: '+String(p.stderr).slice(0,2400));
 const line=p.stdout.trim().split('\n').filter(Boolean).at(-1);
 if(!line)return null;if(line==='t')return true;if(line==='f')return false;return JSON.parse(line);
}
const clusterIds=databases.map(db=>sql(db,"SELECT to_jsonb(system_identifier::text) FROM pg_control_system()"));
assert.ok(clusterIds.every(id=>typeof id==='string'&&id.length>0));
assert.equal(new Set(clusterIds).size,3,'Independent PostgreSQL system identifiers required, not two aliases for one source');
console.log('PASS three independently initialized PostgreSQL clusters: active Taxpayer, original Taxpayer, Office');
const signCommand=(command,origin)=>{const commandText=JSON.stringify(command);return {mode:'ingest',commandText,signature:createHmac('sha256',Buffer.from(keys[origin],'hex')).update(commandText).digest('hex')};};
function rpc(origin,name,a={}){
 const source={
  payment_v1_internal_bridge_config:'public.payment_v1_internal_bridge_config()',
  payment_v1_demo_correction_key:"coalesce(to_jsonb(public.payment_v1_demo_correction_key()),'null'::jsonb)",
  taxpay_demo_received_payment_report_save:'public.taxpay_demo_received_payment_report_save('+t(a.p_capability_hash)+','+t(a.p_event_id)+','+u(a.p_request_key)+','+t(a.p_reason)+')',
  taxpay_demo_correction_save:'public.taxpay_demo_correction_save('+t(a.p_capability_hash)+','+u(a.p_payment_id)+','+u(a.p_request_key)+','+j(a.p_input)+')',
  taxpay_demo_correction_office_initiation:'public.taxpay_demo_correction_office_initiation('+j(a.p_command)+')',
  taxpay_demo_correction_claim:'public.taxpay_demo_correction_claim('+Number(a.p_limit)+','+(a.p_id?u(a.p_id):'NULL::uuid')+')',
  taxpay_demo_original_report_claim:'public.taxpay_demo_original_report_claim('+Number(a.p_limit)+','+(a.p_id?u(a.p_id):'NULL::uuid')+')',
  taxpay_demo_correction_ack:'public.taxpay_demo_correction_ack('+u(a.p_id)+','+u(a.p_claim_token)+','+a.p_success+')',
  taxpay_demo_correction_get:'public.taxpay_demo_correction_get('+u(a.p_id)+')',
  taxpay_demo_correction_list:'public.taxpay_demo_correction_list('+t(a.p_capability_hash)+','+Number(a.p_limit)+','+Number(a.p_offset)+')',
  taxpay_demo_correction_notices:'public.taxpay_demo_correction_notices('+t(a.p_capability_hash)+','+Number(a.p_limit)+','+Number(a.p_offset)+')',
  taxpay_demo_correction_office_decision:'public.taxpay_demo_correction_office_decision('+j(a.p_command)+')',
  taxpay_demo_original_report_decide:'public.taxpay_demo_original_report_decide('+j(a.p_command)+')',
 };
 const office={
  payment_v1_internal_bridge_config:source.payment_v1_internal_bridge_config,
  payment_v1_demo_correction_key:source.payment_v1_demo_correction_key,
  payment_v1_internal_ingest_demo_correction:'public.payment_v1_internal_ingest_demo_correction('+j(a.p_event)+')',
  payment_v1_demo_correction_route:"coalesce(to_jsonb(public.payment_v1_demo_correction_route("+u(a.p_id)+")),'null'::jsonb)",
  payment_v1_internal_claim_commands:'public.payment_v1_internal_claim_commands('+Number(a.p_limit)+')',
  payment_v1_internal_ack_direct_correction:'public.payment_v1_internal_ack_direct_correction('+u(a.p_message_id)+','+u(a.p_claim_token)+','+j(a.p_applied_correction)+')',
  payment_v1_internal_ack_typed_office_correction:'public.payment_v1_internal_ack_typed_office_correction('+u(a.p_message_id)+','+u(a.p_claim_token)+','+j(a.p_applied_correction)+')',
  payment_v1_internal_ack_command:'public.payment_v1_internal_ack_command('+u(a.p_message_id)+','+u(a.p_claim_token)+','+a.p_success+','+(a.p_error===null?'NULL':t(a.p_error))+')',
  payment_v1_internal_ack_correction_command:'public.payment_v1_internal_ack_correction_command('+u(a.p_message_id)+','+u(a.p_claim_token)+','+a.p_success+','+(a.p_review_state===null?'NULL':t(a.p_review_state))+','+(a.p_error===null?'NULL':t(a.p_error))+')',
 };
 const expression=(origin==='office'?office:source)[name];
 if(!expression)throw Error('Unexpected disposable report RPC '+origin+'.'+name);
 return sql(origin==='office'?officeDb:sourceDbFor(origin),'BEGIN; SET LOCAL ROLE service_role; SELECT '+expression+'; COMMIT;');
}
const directMode=process.env.WS04_DIRECT_CORRECTIONS==='1';
const combinedMode=process.env.WS03_COMBINED_RELEASE==='1';
assert.ok(!combinedMode||directMode,'Combined release must exercise the installed direct contract');
if(directMode){
 // Phase02 deliberately tests the historical direct candidate; G05 tests the
 // consolidated migration chain. Require the matching catalog in each lane.
 // Do not infer the lane from a missing column or silently skip current proof.
 const catalog=sql(officeDb,`SELECT jsonb_build_object(
  'projectionColumn',EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='payment_sync.correction_mirrors'::regclass AND attname='source_applied_correction' AND NOT attisdropped),
  'directAck',to_regprocedure('public.payment_v1_internal_ack_direct_correction(uuid,uuid,jsonb)') IS NOT NULL)`);
 assert.deepEqual(catalog,{projectionColumn:combinedMode,directAck:combinedMode},
  'Historical and consolidated direct lanes must have their exact expected Office contracts');
}
const reportMode=!directMode||combinedMode;
const captured=[],decisions=[],ordinaryResponses=[],handlers={};let outage=null,commandOutage=null;
async function routedFetch(input,init){
 const url=new URL(typeof input==='string'?input:input.url);
 const origin=Object.keys(hosts).find(k=>hosts[k]===url.hostname);
 assert.ok(origin&&url.protocol==='https:'&&url.pathname.startsWith('/functions/v1/'),'No external URLs in report harness');
 const path=url.pathname.replace('/functions/v1','');
 const body=JSON.parse(init.body);
 if(path==='/payment-sync-bridge'){
  assert.equal(origin,'office');captured.push(body);
  if(outage===JSON.parse(body.eventText).sourceProject){outage=null;return new Response(JSON.stringify({error:'disposable outage'}),{status:503,headers:{'Content-Type':'application/json'}});}
 }else if(path==='/demo-story1-taxpay/corrections/office-decision'){
  assert.notEqual(origin,'office');decisions.push({origin,body});
  if(commandOutage===JSON.parse(body.commandText).requestId){
   commandOutage=null;
   return new Response(JSON.stringify({error:'disposable command outage'}),{status:503,headers:{'Content-Type':'application/json'}});
  }
 }else throw Error('Unexpected report transport '+path);
 const handler=handlers[origin+'|'+(origin==='office'?'sync':'source')];
 const result=await handler(new Request('http://127.0.0.1'+path+url.search,init));
 if(origin!=='office'&&path==='/demo-story1-taxpay/corrections/office-decision'&&result.ok){
  const command=JSON.parse(body.commandText);
  if(command.caseKind==='CORRECTION_REVIEW'&&command.commandType==='CORRECTION_REVIEW'&&command.officerRole==='SUPER_ADMIN')
   ordinaryResponses.push({messageId:command.messageId,data:await result.clone().json()});
 }
 return result;
}
function load(file,origin){
 let handler=null;const cache=new Map();
 const context={console,TextEncoder,TextDecoder,Request,Response,Headers,URL,btoa,atob,AbortSignal,crypto:webcrypto,Uint8Array,ArrayBuffer,JSON,Date,Error,Number,Promise,RegExp,structuredClone,fetch:routedFetch,
  Deno:{env:{get(name){if(name==='SUPABASE_URL')return 'https://'+hosts[origin];if(name==='SUPABASE_ANON_KEY')return 'disposable-anon';if(name==='SUPABASE_SERVICE_ROLE_KEY')return 'disposable-service';if(name==='SUPABASE_SECRET_KEYS')return JSON.stringify({default:'disposable-service'});return null;}},serve(fn){handler=fn;}}};
 function evaluate(path){
  const absolute=resolve(path);if(cache.has(absolute))return cache.get(absolute).exports;
  const module={exports:{}};cache.set(absolute,module);
  const code=transformSync(readFileSync(absolute,'utf8'),{loader:'ts',format:'cjs',target:'es2022'}).code;
  vm.runInNewContext(code,{...context,module,exports:module.exports,require(spec){
   if(spec.startsWith('.'))return evaluate(resolve(dirname(absolute),spec));
   assert.match(spec,/^npm:@supabase\/supabase-js@/);
   return {createClient:()=>({rpc:async(name,args)=>{try{return {data:rpc(origin,name,args),error:null};}catch(e){return {data:null,error:{message:String(e.message)}};}}})};
  }},{filename:absolute,timeout:5000});
  return module.exports;
 }
 evaluate(file);assert.equal(typeof handler,'function');return handler;
}
async function call(origin,kind,path,body,cap){
 const h=handlers[origin+'|'+kind];
 const response=await h(new Request('http://127.0.0.1'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(cap?{'x-taxpay-guest-capability':cap}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}));
 return {status:response.status,data:await response.json()};
}
const profile=(id,db=sourceDb)=>sql(db,'SELECT public.taxpay_demo_profile_login('+t(id)+','+t(id)+');');
const capHash=c=>createHash('sha256').update(c).digest('hex');
const payer=profile('user1'),recipient=profile('user2'),outsider=profile('user3');
assert.ok(payer.capability&&recipient.capability&&outsider.capability);
const seed=sql(sourceDb,"SELECT data FROM demo_payment.story_payments WHERE data#>>'{details,allocations,0,allocationId}'='ws3-edge-sql-allocation-2' ORDER BY created_at DESC LIMIT 1;");
assert.ok(seed?.details?.allocations?.length,'Existing validated paired fixture is required');
// Reuse the existing pairedCorrectionOfficeSql fixture's exact hosted-history
// DDL, omitting all pg_net dispatch triggers. All credentials are synthetic.
function fixtureExcerpt(path,startMarker,endMarker){
 const text=readFileSync(resolve(path),'utf8'),start=text.indexOf(startMarker),end=text.indexOf(endMarker,start);
 assert.ok(start>=0&&end>start,'Existing bridge fixture DDL is required: '+path);
 return text.slice(start,end);
}
const originalSettings=fixtureExcerpt('supabase/hosted_migration_history/20261016222840_payment_v1_taxpayer_requests.sql','create table payment_sync.settings (','insert into payment_sync.settings').replace('create table payment_sync.settings (','create table if not exists payment_sync.settings (');
const originalBridge=fixtureExcerpt('supabase/hosted_migration_history/20261017063603_payment_v1_hosted_bridge.sql','create table payment_sync.bridge_config (','-- pg_net transmits only after the inserting transaction commits.').replace('create table payment_sync.bridge_config (','create table if not exists payment_sync.bridge_config (').replace('create function public.payment_v1_internal_bridge_config()','create or replace function public.payment_v1_internal_bridge_config()');
sql(originalDb,'BEGIN;'+originalSettings+originalBridge+
 "INSERT INTO payment_sync.settings(singleton,origin) VALUES(true,'TAXPAY_SQL') ON CONFLICT(singleton) DO UPDATE SET origin=excluded.origin;"+
 'INSERT INTO payment_sync.bridge_config(singleton,self_url,peer_url,dispatch_token,signing_key,enabled) VALUES(true,'+
 t('https://'+hosts.original+'/functions/v1/payment-sync-bridge')+','+t('https://'+hosts.office+'/functions/v1/payment-sync-bridge')+','+t('11'.repeat(32))+','+t(keys.original)+',true) ON CONFLICT(singleton) DO UPDATE SET self_url=excluded.self_url,peer_url=excluded.peer_url,dispatch_token=excluded.dispatch_token,signing_key=excluded.signing_key,enabled=true; SELECT true; COMMIT;');
const keyConfig=sql(originalDb,'SELECT public.payment_v1_internal_bridge_config();');
const officeConfig=sql(officeDb,'SELECT public.payment_v1_internal_bridge_config();');
assert.equal(keyConfig.signingKey,keys.original);assert.equal(officeConfig.signingKey,keys.original);
const profiles={v2:{payer,recipient,outsider},original:!reportMode?null:{payer:profile('user1',originalDb),recipient:profile('user2',originalDb),outsider:profile('user3',originalDb)}};
if(reportMode){
 assert.ok(Object.values(profiles.original).every(p=>p.capability),'Original fixture must authenticate independently');
 // Recreate the exact existing paired payment's saved-recipient fixture in
 // the independent original cluster via the normal capability-bound RPCs.
 const hash=capHash(profiles.original.payer.capability);
 const list=sql(originalDb,'SELECT public.taxpay_guest_beneficiary_create_list('+t(hash)+','+t('WS3 Edge SQL '+randomUUID())+');');
 assert.ok(list?.id);
 const beneficiaries=[{tin:'222222222222',display_name:'WS3 recipient 2',tag:'clients'},{tin:'333333333333',display_name:'WS3 recipient 3',tag:'clients'}];
 assert.equal(sql(originalDb,'SELECT public.taxpay_guest_beneficiary_add('+t(hash)+','+u(list.id)+','+j(beneficiaries)+');'),2);
}
for(const db of [sourceDb,officeDb])sql(db,'INSERT INTO payment_sync.demo_correction_bridge_key(singleton,signing_key) VALUES(true,'+t(keys.v2)+') ON CONFLICT(singleton) DO UPDATE SET signing_key=excluded.signing_key; SELECT true;');
for(const origin of ['original','v2'])handlers[origin+'|source']=load(resolve('supabase/functions/demo-story1-taxpay/index.ts'),origin);
handlers['office|sync']=load(resolve(officeRoot,'supabase/functions/payment-sync-bridge/index.ts'),'office');
handlers['office|command']=load(resolve(officeRoot,'supabase/functions/payment-command-bridge/index.ts'),'office');
const sourcePath='/demo-story1-taxpay/corrections';
const fingerprint=db=>sql(db,"SELECT jsonb_build_object('count',count(*),'digest',md5(string_agg(to_jsonb(p)::text,'|' ORDER BY id))) FROM demo_payment.story_payments p;");
const sourceSync=(db,id)=>sql(db,"SELECT jsonb_build_object('state',office_sync_state,'attempts',sync_attempts,'backoff',sync_next_at>now(),'released',sync_claim_token IS NULL,'acked',office_ack_at IS NOT NULL) FROM taxpay_guest_private.story_correction_requests WHERE id="+u(id));
const commandState=id=>sql(officeDb,"SELECT jsonb_build_object('state',delivery_state,'attempts',attempts,'backoff',next_attempt_at>now(),'released',claim_token IS NULL) FROM payment_sync.control_outbox WHERE message_id="+u(id));
const decisionState=(db,id)=>sql(db,"SELECT to_jsonb(review_state) FROM taxpay_guest_private.story_correction_requests WHERE id="+u(id));
const commandRoundTrip=async(id,messageId,origin)=>{
 const db=sourceDbFor(origin),previous=decisionState(db,id);
 commandOutage=id;
 const failed=await call('office','command','/payment-command-bridge',{mode:'dispatch',token:officeConfig.dispatchToken});
 assert.equal(failed.status,200);
 assert.equal(commandOutage,null,'The target command must actually encounter the simulated outage');
 const first=commandState(messageId);
 assert.deepEqual(first,{state:'FAILED',attempts:1,backoff:true,released:true});
 assert.equal(decisionState(db,id),previous,'The unavailable source cannot acquire a decision');
 const capturedBefore=decisions.filter(x=>JSON.parse(x.body.commandText).requestId===id);
 assert.equal(capturedBefore.length,1);
 sql(officeDb,"UPDATE payment_sync.control_outbox SET next_attempt_at=now()-interval '1 second' WHERE message_id="+u(messageId)+"; SELECT true;");
 const retry=await call('office','command','/payment-command-bridge',{mode:'dispatch',token:officeConfig.dispatchToken});
 assert.equal(retry.status,200);
 const attempts=decisions.filter(x=>JSON.parse(x.body.commandText).requestId===id);
 assert.equal(attempts.length,2);
 assert.deepEqual(attempts[0],attempts[1],'Command bytes and signature must survive retries');
 const after=commandState(messageId);
 assert.equal(after.state,'ACKNOWLEDGED');assert.equal(after.attempts,2);assert.equal(after.released,true);
 return attempts[1];
};
sql(officeDb,"INSERT INTO auth.users(id,email,email_confirmed_at,is_anonymous) VALUES("+u(admin)+",'shihabshajib01@gmail.com',now(),false) ON CONFLICT(id) DO UPDATE SET email_confirmed_at=excluded.email_confirmed_at,is_anonymous=false; SELECT true;");
if(reportMode)for(const [origin,action] of [['original','APPROVE'],['original','REJECT'],['v2','APPROVE'],['v2','REJECT']]){
 const laneDb=sourceDbFor(origin),otherOrigin=origin==='original'?'v2':'original',otherDb=sourceDbFor(otherOrigin);
 const {payer,recipient,outsider}=profiles[origin];
 const beforeSource=fingerprint(laneDb),beforeOther=fingerprint(otherDb),beforeOffice=fingerprint(officeDb);
 const payload=structuredClone(seed),key=randomUUID();
 payload.idempotencyKey=key;payload.sessionId=payer.paymentSessionId;
 payload.details.receiptReference='SIM-'+key;payload.details.receiptSnapshot.challanNo='SIM-'+key;
 const staged=sql(laneDb,'SELECT public.taxpay_demo_story1_initiate('+t(capHash(payer.capability))+','+j(payload)+');');
 assert.equal(staged.status,'SIMULATED_INITIATED');
 const stageBefore=sql(laneDb,'SELECT to_jsonb(i) FROM demo_payment.story_payment_initiations i WHERE id='+u(staged.id));
 assert.ok(stageBefore);
 const eventId=staged.id+':allocation:1',input={caseKind:'UNSOLICITED_PAYMENT_REPORT',eventId,requestKey:randomUUID(),reason:'Disposable v7 recipient reported unfamiliar initiated payment'};
 const wrong=await call(origin,'source',sourcePath,input,outsider.capability);assert.equal(wrong.status,403);
 outage=origin;const failed=await call(origin,'source',sourcePath,input,recipient.capability);
 assert.equal(failed.status,200);assert.equal(failed.data.data.paymentCompleted,false);assert.equal(failed.data.data.officeSyncState,'PENDING');
 const report=failed.data.data,id=report.id;
 assert.deepEqual(sourceSync(laneDb,id),{state:'PENDING',attempts:1,backoff:true,released:true,acked:false});
 assert.equal(sql(laneDb,'SELECT to_jsonb(demo_id) FROM taxpay_guest_private.story_correction_requests WHERE id='+u(id)),'user2');
 assert.equal(sql(officeDb,'SELECT count(*) FROM payment_sync.correction_mirrors WHERE inquiry_id='+u(id)),0);
 sql(laneDb,'UPDATE taxpay_guest_private.story_correction_requests SET sync_next_at=now() WHERE id='+u(id)+'; SELECT true;');
 const retried=await call(origin,'source',sourcePath,{...input,requestKey:randomUUID()},recipient.capability);
 assert.equal(retried.status,200);assert.equal(retried.data.data.id,id);assert.equal(retried.data.data.officeSyncState,'ACKNOWLEDGED');assert.equal(retried.data.data.paymentCompleted,false);
 const sourceAfter=sourceSync(laneDb,id);
 assert.equal(sourceAfter.attempts,2);assert.equal(sourceAfter.acked,true);assert.equal(sourceAfter.released,true);
 const events=captured.filter(x=>JSON.parse(x.eventText).requestId===id);assert.equal(events.length,2);assert.equal(events[0].eventText,events[1].eventText);
 const event=JSON.parse(events[1].eventText);
 assert.equal(event.sourceProject,origin);assert.equal(event.payload.recipientEventId,eventId);assert.equal(event.payload.recipientInitiation.state,'SIMULATED_INITIATED');assert.equal(event.payload.targetAllocationId,payload.details.allocations[0].allocationId);
 const mirrored=sql(officeDb,'SELECT jsonb_build_object(\'source\',s.source_project,\'id\',m.inquiry_id,\'payment\',m.source_payment_id,\'allocation\',m.target_allocation_id,\'payload\',m.inquiry_payload) FROM payment_sync.correction_mirrors m JOIN payment_sync.demo_correction_sources s ON s.inquiry_id=m.inquiry_id WHERE m.inquiry_id='+u(id));
 assert.equal(mirrored.source,origin);assert.equal(mirrored.id,id);assert.equal(mirrored.payment,staged.id);assert.equal(mirrored.allocation,event.payload.targetAllocationId);assert.deepEqual(mirrored.payload,event.payload);
 const forged=await call('office','sync','/payment-sync-bridge',{...events[1],eventText:JSON.stringify({...event,sourceProject:origin==='v2'?'original':'v2'})});
 assert.equal(forged.status,401);
 const replay=await call('office','sync','/payment-sync-bridge',events[1]);assert.equal(replay.status,200);assert.equal(replay.data.duplicate,true);
 const actor=admin, rpcName='payment_v1_original_report_action', requestKey=randomUUID();
 const act=(uid,name,verb,key)=>sql(officeDb,"BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub',"+t(uid)+",true); SELECT public."+name+"("+u(id)+","+t(verb)+",'Received disposable recipient report',"+u(key)+"); COMMIT;");
 {
  assert.throws(()=>act(maker,'payment_v1_original_report_action',action,randomUUID()),/Verified Super Admin required/);
  if(combinedMode){
   assert.throws(()=>act(maker,'payment_v1_correction_officer_action','MAKER_ACKNOWLEDGE',randomUUID()),/Verified Office Super Admin required/);
   assert.throws(()=>act(admin,'payment_v1_correction_officer_action','APPROVE',randomUUID()),/Payment reports require verified Super Admin report review/);
  }else{
   assert.throws(()=>act(maker,'payment_v1_correction_officer_action','MAKER_ACKNOWLEDGE',randomUUID()),/Payment reports require verified Super Admin review/);
  }
 }
 const queued=act(actor,rpcName,action,requestKey);
 const replayed=act(actor,rpcName,action,requestKey);
 assert.equal(replayed.messageId,queued.messageId);assert.equal(replayed.replayed,true);
 const expected=action==='APPROVE'?'APPROVED':action==='REJECT'?'REJECTED':'MAKER_ACKNOWLEDGED';
 assert.equal(queued.queued,true);
 const cmd=await commandRoundTrip(id,queued.messageId,origin);
 assert.equal(cmd?.origin,origin);assert.equal(JSON.parse(cmd.body.commandText).sourceProject,origin);
 assert.equal(JSON.parse(cmd.body.commandText).officerRole,'SUPER_ADMIN');assert.equal(JSON.parse(cmd.body.commandText).action,action);
 const exactCommand=JSON.parse(cmd.body.commandText);
 assert.equal(createHmac('sha256',Buffer.from(keys[origin],'hex')).update(cmd.body.commandText).digest('hex'),cmd.body.signature);
 const commandReplay=await call(origin,'source',sourcePath+'/office-decision',cmd.body);assert.equal(commandReplay.status,200);assert.equal(commandReplay.data.reviewState,expected);
 const conflicting=await call(origin,'source',sourcePath+'/office-decision',signCommand({...exactCommand,reason:'Conflicting replay of existing report'},origin));
 assert.equal(conflicting.status,409,'A correctly signed conflicting replay must be rejected');
 assert.equal(sql(officeDb,"SELECT to_jsonb(delivery_state) FROM payment_sync.control_outbox WHERE message_id="+u(exactCommand.messageId)),'ACKNOWLEDGED');
 const read=await call(origin,'source',sourcePath+'?limit=100&offset=0',undefined,recipient.capability);
 const current=read.data.data.find(x=>x.id===id);
 assert.equal(current.reviewState,expected);assert.equal(current.paymentCompleted,false);
 const notices=await call(origin,'source',sourcePath+'/notices?limit=100&offset=0',undefined,recipient.capability);
 assert.equal(notices.data.data.items.filter(x=>x.requestId===id&&x.code==='REPORT_'+expected).length,1);
 const outsiderRead=await call(origin,'source',sourcePath+'?limit=100&offset=0',undefined,outsider.capability);
 assert.equal(outsiderRead.status,200);assert.equal(outsiderRead.data.data.some(x=>x.id===id),false);
 assert.deepEqual(sql(laneDb,'SELECT to_jsonb(i) FROM demo_payment.story_payment_initiations i WHERE id='+u(staged.id)),stageBefore);
 const wrongSource=await call(origin==='original'?'v2':'original','source',sourcePath+'/office-decision',cmd.body);
 assert.ok([401,403].includes(wrongSource.status));
 const wrongSourceValidSignature=await call(otherOrigin,'source',sourcePath+'/office-decision',signCommand(exactCommand,otherOrigin));
 assert.equal(wrongSourceValidSignature.status,403,'Even a valid destination signature cannot change the signed source');
 assert.equal(sql(otherDb,'SELECT count(*) FROM taxpay_guest_private.story_correction_requests WHERE id='+u(id)),0,'Wrong source must have no persisted case');
 assert.equal(sql(officeDb,'SELECT to_jsonb(review_state) FROM payment_sync.correction_mirrors WHERE inquiry_id='+u(id)),expected);
 assert.deepEqual(fingerprint(laneDb),beforeSource);assert.deepEqual(fingerprint(otherDb),beforeOther);assert.deepEqual(fingerprint(officeDb),beforeOffice);
 console.log('PASS '+origin+' '+action+' actual signed report/ACK/decision before payment completion, exact allocation/provenance, retry, replay, cross-source denial and unchanged payment ledgers');
}

/** Replacement ordinary-correction acceptance. Use only the existing completed
 * and mirrored disposable source payment; never manufacture settled credits. */
if(directMode){
 const payment=sql(sourceDb,"SELECT jsonb_build_object('id',id,'data',data) FROM demo_payment.story_payments WHERE status='SIMULATED_SUCCESS' AND data#>>'{details,allocations,0,allocationId}'='ws3-edge-sql-allocation-2' AND data#>>'{details,payerId}'='user1' ORDER BY created_at DESC LIMIT 1;");
 assert.ok(payment?.id&&payment.data?.details?.allocations?.length>=2,'Previously accepted paired payment is required');
 assert.deepEqual(sql(officeDb,"SELECT data FROM demo_payment.story_payments WHERE id="+u(payment.id)+" AND status='SIMULATED_SUCCESS';"),payment.data);
 const originalSource=fingerprint(sourceDb),historicalSource=fingerprint(originalDb),originalOffice=fingerprint(officeDb);
 const details=payment.data.details,snapshot=details.receiptSnapshot??{};
 const officeAction=(uid,expression)=>sql(officeDb,"BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub',"+t(uid)+",true); SELECT "+expression+"; COMMIT;");
 const readCases=async(p)=>{const r=await call('v2','source',sourcePath+'?limit=100&offset=0',undefined,p.capability);assert.equal(r.status,200);assert.ok(Array.isArray(r.data.data));return r.data.data;};
 const readNotices=async(p)=>{const r=await call('v2','source',sourcePath+'/notices?limit=100&offset=0',undefined,p.capability);assert.equal(r.status,200);return r.data.data.items;};
 const dispatch=async(id,messageId=id)=>{
  const command=await commandRoundTrip(id,messageId,'v2');
  assert.ok(command,'Office must actually dispatch the signed command');
  assert.equal(command.origin,'v2');
  const envelope=JSON.parse(command.body.commandText);
  assert.equal(envelope.sourceProject,'v2');assert.equal(envelope.officerRole,'SUPER_ADMIN');
  const replay=await call('v2','source',sourcePath+'/office-decision',command.body);
  assert.equal(replay.status,200);
  const crossSource=await call('original','source',sourcePath+'/office-decision',command.body);
  assert.ok([401,403].includes(crossSource.status));
  assert.equal(createHmac('sha256',Buffer.from(keys.v2,'hex')).update(command.body.commandText).digest('hex'),command.body.signature);
  const wrongSourceValidSignature=await call('original','source',sourcePath+'/office-decision',signCommand(envelope,'original'));
  assert.equal(wrongSourceValidSignature.status,403);
  assert.equal(sql(originalDb,'SELECT count(*) FROM taxpay_guest_private.story_correction_requests WHERE id='+u(id)),0,'Direct corrections must not persist in the original source');
  const conflicting=await call('v2','source',sourcePath+'/office-decision',signCommand({...envelope,reason:'Conflicting direct command replay'},'v2'));
  assert.equal(conflicting.status,409,'A correctly signed conflicting direct replay must be rejected');
  assert.equal(sql(officeDb,"SELECT to_jsonb(delivery_state) FROM payment_sync.control_outbox WHERE message_id="+u(envelope.messageId)),'ACKNOWLEDGED');
  return {envelope,replayed:replay.data};
 };
 for(const [action,year] of [['APPROVE','2027-2028'],['REJECT','2028-2029']]){
  const input={paymentId:payment.id,requestKey:randomUUID(),allocationIndex:0,
   allocationId:details.allocations[0].allocationId,proposedAY:year,proposedCircle:'',proposedHeadCode:'',
   reason:'Disposable ordinary correction request for exact allocation'};
  const denied=await call('v2','source',sourcePath,input,outsider.capability);
  assert.equal(denied.status,403,'Unrelated account may not submit a correction on payer-owned source');
  outage='v2';
  const first=await call('v2','source',sourcePath,input,payer.capability);
  assert.equal(first.status,200);
  const id=first.data.data.id;
  assert.equal(first.data.data.caseKind,'CORRECTION_REVIEW');
  assert.equal(first.data.data.officeSyncState,'PENDING');
  assert.deepEqual(sourceSync(sourceDb,id),{state:'PENDING',attempts:1,backoff:true,released:true,acked:false});
  assert.equal(sql(sourceDb,'SELECT to_jsonb(demo_id) FROM taxpay_guest_private.story_correction_requests WHERE id='+u(id)),'user1');
  sql(sourceDb,"UPDATE taxpay_guest_private.story_correction_requests SET sync_next_at=now() WHERE id="+u(id)+"; SELECT true;");
  const retry=await call('v2','source',sourcePath,input,payer.capability);
  assert.equal(retry.status,200);assert.equal(retry.data.data.id,id);assert.equal(retry.data.data.officeSyncState,'ACKNOWLEDGED');
  const sourceAfter=sourceSync(sourceDb,id);
  assert.equal(sourceAfter.attempts,2);assert.equal(sourceAfter.acked,true);assert.equal(sourceAfter.released,true);
  const events=captured.filter(x=>JSON.parse(x.eventText).requestId===id);
  assert.equal(events.length,2);assert.equal(events[0].eventText,events[1].eventText);
  const event=JSON.parse(events[1].eventText);
  assert.equal(event.sourceProject,'v2');
  assert.equal(event.payload.originalPaymentId,payment.id);
  assert.equal(event.payload.originalReference,snapshot.challanNo||details.receiptReference);
  assert.equal(event.payload.targetAllocationId,input.allocationId);
  assert.equal(event.payload.correctionChanges.proposedAY,year);
  assert.equal(event.payload.correctionChanges.currentAY,retry.data.data.currentAY);
  assert.equal(event.payload.mayChangeFinancialRecords,false);
  assert.equal(createHmac('sha256',Buffer.from(keys.v2,'hex')).update(events[1].eventText).digest('hex'),events[1].signature);
  assert.deepEqual(sql(officeDb,'SELECT inquiry_payload FROM payment_sync.correction_mirrors WHERE inquiry_id='+u(id)),event.payload);
  assert.equal(sql(officeDb,'SELECT to_jsonb(source_project) FROM payment_sync.demo_correction_sources WHERE inquiry_id='+u(id)),'v2');
  const queue=officeAction(admin,'public.payment_v1_correction_queue_page(200,NULL,NULL)');
  const item=queue.items.find(x=>x.requestId===id);
  assert.ok(item,'Verified Super Admin sees exact ordinary request');
  assert.equal(item.caseKind,'CORRECTION_REVIEW');assert.ok(item.availableActions.includes(action));
  const key=randomUUID(),reason='Verified disposable Super Admin '+action.toLowerCase();
  const decisionCall='public.payment_v1_correction_officer_action('+u(id)+','+t(action)+','+t(reason)+','+u(key)+')';
  assert.throws(()=>officeAction(maker,decisionCall),/Verified Office Super Admin required/);
  const queued=officeAction(admin,decisionCall),repeated=officeAction(admin,decisionCall);
  assert.equal(queued.queued,true);assert.equal(repeated.messageId,queued.messageId);assert.equal(repeated.replayed,true);
  const signed=await dispatch(id,queued.messageId),expected=action==='APPROVE'?'APPROVED':'REJECTED';
  assert.equal(signed.envelope.caseKind,'CORRECTION_REVIEW');assert.equal(signed.envelope.action,action);
  assert.equal(signed.replayed.reviewState,expected);
  const read=(await readCases(payer)).find(x=>x.id===id);
  assert.ok(read);assert.equal(read.reviewState,expected);assert.equal(read.reviewReason,reason);
  const initialResponses=ordinaryResponses.filter(r=>r.messageId===queued.messageId);
  assert.equal(initialResponses.length,1,'Exactly one successful direct decision response after simulated outage');
  assert.deepEqual(initialResponses[0].data,signed.replayed,'Initial and replayed signed decision readback must be identical');
  if(action==='APPROVE'){
   const applied={paymentId:payment.id,allocationIndex:0,
    allocationId:input.allocationId,assessmentYear:year,circle:retry.data.data.proposedCircle,
    headCode:retry.data.data.proposedHeadCode,sourceProject:'v2',decisionMessageId:queued.messageId};
   assert.deepEqual(read.appliedCorrection,applied);
   assert.deepEqual(signed.replayed.appliedCorrection,applied,'Signed response must carry exact persisted applied projection');
   if(combinedMode){
    assert.deepEqual(sql(officeDb,'SELECT source_applied_correction FROM payment_sync.correction_mirrors WHERE inquiry_id='+u(id)),applied,'Office must persist exact source-confirmed applied correction');
   }
  }else{
   assert.equal(read.appliedCorrection,null);
   assert.equal(signed.replayed.appliedCorrection,undefined,'Rejection must not claim an applied revision');
   if(combinedMode){
    assert.equal(sql(officeDb,'SELECT source_applied_correction FROM payment_sync.correction_mirrors WHERE inquiry_id='+u(id)),null,'Office rejection must not persist an applied correction');
   }
  }
  assert.equal(sql(officeDb,'SELECT to_jsonb(review_state) FROM payment_sync.correction_mirrors WHERE inquiry_id='+u(id)),expected);
  assert.equal((await readNotices(payer)).filter(x=>x.requestId===id&&x.code===expected).length,1);
  assert.equal((await readCases(outsider)).some(x=>x.id===id),false);
  assert.equal((await readNotices(outsider)).some(x=>x.requestId===id),false);
  console.log('PASS ordinary '+action+' via actual Edge/SQL: owner persistence, immutable event retry, direct queue, signed decision, applied projection, notification and replay');
 }
 const index=1,allocation=details.allocations[index],snap=snapshot.allocationItems?.[index]??{},line=details.lines?.[index]??{};
 const currentAY=allocation.assessmentYear||snap.assessmentYear||line.assessmentYear||snapshot.assessmentYear||details.assessmentYear||'';
 const currentCircle=snapshot.taxCircle??details.taxCircle??'';
 const currentHeadCode=snap.economicCode||line.economicCode||snapshot.items?.[index]?.economicCode||'';
 const typed={allocationIndex:index,allocationId:allocation.allocationId,currentAY,currentCircle,currentHeadCode,
  proposedAY:'2027-2028',proposedCircle:currentCircle,proposedHeadCode:currentHeadCode};
 assert.equal(allocation.taxpayerTin,'333333333333','Direct correction must target the verified fixture recipient');
 const reference=snapshot.challanNo||details.receiptReference,requestKey=randomUUID();
 const initiate='public.payment_v1_office_initiate_correction('+u(payment.id)+','+t(allocation.taxpayerTin)+','+t(reference)+','+
  t('Verified disposable direct correction reason')+','+t('Correct selected assessment year')+','+t('Existing source payment evidence')+','+u(requestKey)+','+j(typed)+')';
 assert.throws(()=>officeAction(maker,initiate),/Verified Office Super Admin required/);
 const initiated=officeAction(admin,initiate),again=officeAction(admin,initiate);
 assert.equal(again.caseId,initiated.caseId);assert.equal(again.replayed,true);
 const id=initiated.caseId,signed=await dispatch(id);
 assert.equal(signed.envelope.commandType,'OFFICE_CORRECTION_INITIATED');assert.deepEqual(signed.envelope.typedCorrection,typed);
 const applied={paymentId:payment.id,allocationIndex:index,allocationId:allocation.allocationId,
  assessmentYear:typed.proposedAY,circle:typed.proposedCircle,headCode:typed.proposedHeadCode,sourceProject:'v2',decisionMessageId:id};
 assert.deepEqual(signed.replayed.appliedCorrection,applied);
 assert.deepEqual(sql(officeDb,'SELECT source_applied_correction FROM payment_sync.office_initiated_corrections WHERE case_id='+u(id)),applied);
 const target=profile('user3'),own=(await readCases(target)).find(x=>x.id===id);
 assert.ok(own);assert.equal(own.initiatedBy,'OFFICE');assert.equal(own.reviewState,'APPROVED');assert.deepEqual(own.appliedCorrection,applied);
 assert.equal((await readNotices(target)).filter(x=>x.requestId===id&&x.code==='OFFICE_INITIATED').length,1);
 assert.equal((await readCases(recipient)).some(x=>x.id===id),false);
 assert.equal((await readNotices(recipient)).some(x=>x.requestId===id),false);
 assert.deepEqual(fingerprint(sourceDb),originalSource);assert.deepEqual(fingerprint(originalDb),historicalSource);assert.deepEqual(fingerprint(officeDb),originalOffice);
 console.log('PASS direct typed Office initiation via actual Edge/SQL: exact allocation, persisted source projection, typed Office acknowledgement, owner notification, replay, account isolation and immutable financial parents');
 console.log('PASS G05 SQL-21–25: independent source routing, both-end ACK/readback, both-direction outages/backoff, exact signed replay, unchanged financial parents and owner-bound notices');
}
