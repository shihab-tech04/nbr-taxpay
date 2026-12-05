// Actual source Edge and Office registration adapter, backed by independent
// disposable PostgreSQL clusters. Office identity verification transport is
// isolated; this does not certify hosted Auth, hosted SQL or browser rendering.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import {transformSync} from 'esbuild';

const officeRoot=process.env.WS06_REGISTRATION_OFFICE_SOURCE;
assert.ok(officeRoot,'Exact Office candidate required');
const sourceUrls={
 original:'https://eyqhoavnitkrajvyqvxn.supabase.co',
 v2:'https://gmuhitmaynfhipcvbvkh.supabase.co'
};
const officeUrl='https://ihbtabrvmyiwikqqbhrf.supabase.co';
const databases={original:process.env.WS3_ORIGINAL_TAXPAYER_DB_URL,v2:process.env.WS3_TAXPAYER_DB_URL};
for(const url of Object.values(databases)){
 assert.ok(url,'Disposable PostgreSQL URL required');
 const parsed=new URL(url);
 assert.equal(parsed.protocol,'postgresql:');
 assert.ok(['127.0.0.1','localhost'].includes(parsed.hostname),'Only loopback SQL is permitted');
 assert.ok(parsed.port,'Explicit disposable port required');
}
assert.notEqual(new URL(databases.original).port,new URL(databases.v2).port);
const sourcePath='supabase/functions/taxpay-office-registration-profiles/index.ts';
const source=readFileSync(sourcePath,'utf8');
const adminUid=source.match(/const OFFICE_ADMIN_UID='([^']+)'/)?.[1];
const adminEmail=source.match(/const OFFICE_ADMIN_EMAIL='([^']+)'/)?.[1];
assert.ok(adminUid&&adminEmail,'Existing approved identity contract required');
const token='isolated-office-admin-bearer';
const sourceKey='isolated-registration-service-key';
const origin='https://shihab-tech04.github.io';
const normalize=value=>JSON.parse(JSON.stringify(value));
const literal=value=>"'"+String(value).replaceAll("'","''")+"'";
let readCount=0;
function sql(lane,query){
 const result=execFileSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1',databases[lane],'-c',
  'BEGIN READ ONLY; SET LOCAL ROLE service_role; '+query+'; COMMIT;'],{encoding:'utf8'});
 return JSON.parse(result.trim());
}
function queryBuilder(lane){
 const filters=[];let maximum=100,ordered=false,selected=false;
 const builder={
  select(columns){assert.equal(columns,'account_id,tin,profile,revision,updated_at');selected=true;return builder},
  order(column,options){assert.equal(column,'account_id');assert.equal(options.ascending,true);ordered=true;return builder},
  limit(value){assert.equal(value,100);maximum=value;return builder},
  eq(column,value){assert.equal(column,'tin');assert.match(value,/^\d{12}$/);filters.push('tin='+literal(value));return builder},
  gt(column,value){assert.equal(column,'account_id');assert.equal(typeof value,'string');filters.push('account_id>'+literal(value));return builder},
  then(resolve,reject){
   try{
    assert.ok(selected&&ordered);readCount++;
    const data=sql(lane,"SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.account_id),'[]'::jsonb)::text FROM (SELECT account_id,tin,profile,revision,updated_at FROM public.taxpay_taxpayer_registration_profiles "+(filters.length?'WHERE '+filters.join(' AND '):'')+' ORDER BY account_id LIMIT '+maximum+') r');
    return Promise.resolve({data,error:null}).then(resolve,reject);
   }catch(e){return Promise.resolve({data:null,error:{message:'Disposable registration SQL read failed'}}).then(resolve,reject);}
  }
 };
 return builder;
}
let identity={id:adminUid,email:adminEmail,email_confirmed_at:'2026-01-01T00:00:00Z',is_anonymous:false};
function loadGateway(lane,configuredUrl=sourceUrls[lane]){
 let handler;
 const module={exports:{}};
 vm.runInNewContext(transformSync(source,{loader:'ts',format:'cjs',target:'es2022'}).code,{
  console,URL,Request,Response,Headers,Set,JSON,module,exports:module.exports,
  Deno:{env:{get:k=>k==='SUPABASE_URL'?configuredUrl:k==='SUPABASE_SERVICE_ROLE_KEY'?sourceKey:undefined},serve:h=>{handler=h}},
  require(spec){
   assert.match(spec,/^npm:@supabase\/supabase-js@/);
   return {createClient:(url,key)=>{
    if(url===officeUrl)return {auth:{getUser:async access=>access===token?{data:{user:identity},error:null}:{data:{user:null},error:{message:'Denied'}}}};
    assert.equal(url,configuredUrl);assert.equal(key,sourceKey);
    return {from:table=>{assert.equal(table,'taxpay_taxpayer_registration_profiles');return queryBuilder(lane)}};
   }};
  }
 },{filename:sourcePath,timeout:5000});
 assert.equal(typeof handler,'function');return handler;
}
const gateways={original:loadGateway('original'),v2:loadGateway('v2')};

// Paired Edge/Office acceptance runs only against the two loopback databases
// validated above. Normalize provenance in disposable fixture rows so this
// test exercises the strict 24-field + source metadata contract without
// changing production profile data or weakening the Office adapter.
const REGISTRATION_FIXTURE_SOURCE_UPDATED_AT='2026-12-05T00:00:00.000Z';
function seedRegistrationFixtures(lane){
 const query=`WITH updated AS (
  UPDATE public.taxpay_taxpayer_registration_profiles
  SET profile=jsonb_set(
    jsonb_set(profile,'{source}',to_jsonb(${literal('SYNTHETIC')}::text),true),
    '{sourceUpdatedAt}',to_jsonb(${literal(REGISTRATION_FIXTURE_SOURCE_UPDATED_AT)}::text),true)
  RETURNING 1
 ) SELECT count(*) FROM updated`;
 const count=Number(execFileSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1',databases[lane],'-c',query],{encoding:'utf8'}).trim());
 assert.ok(Number.isSafeInteger(count)&&count>0,`Expected disposable registration fixture rows for ${lane}`);
}
for(const lane of ['original','v2'])seedRegistrationFixtures(lane);
const request=(lane,bearer=token,query='',requestOrigin=origin)=>new Request(sourceUrls[lane]+'/functions/v1/taxpay-office-registration-profiles'+query,{headers:{origin:requestOrigin,...(bearer?{Authorization:'Bearer '+bearer}:{})}});
const data={};
for(const lane of ['original','v2']){
 const before=readCount;
 for(const [bearer,status] of [['',401],['wrong-bearer-value',403]]){
  assert.equal((await gateways[lane](request(lane,bearer))).status,status);
 }
 assert.equal((await gateways[lane](request(lane,token,'','https://untrusted.invalid'))).status,403);
 assert.equal((await gateways[lane](request(lane,token,'?tin=invalid'))).status,400);
 identity={...identity,is_anonymous:true};
 assert.equal((await gateways[lane](request(lane))).status,403);
 identity={...identity,is_anonymous:false};
 assert.equal(readCount,before,'Unauthorized requests must not read SQL');
 const result=await gateways[lane](request(lane));
 assert.equal(result.status,200);
 data[lane]=await result.json();
 assert.equal(data[lane].sourceProject,lane);
 assert.ok(data[lane].profiles.length>0,'Existing disposable source rows required');
 for(const row of data[lane].profiles){
  assert.equal(row.tin,row.profile.tin);
  assert.equal(Object.keys(row.profile).length,26);
  assert.equal(row.profile.source,'SYNTHETIC');
  assert.equal(row.profile.sourceUpdatedAt,REGISTRATION_FIXTURE_SOURCE_UPDATED_AT);
 }
 const filtered=await gateways[lane](request(lane,token,'?tin='+data[lane].profiles[0].tin));
 assert.equal(filtered.status,200);
 assert.equal((await filtered.json()).profiles.length,1);
}
const before=readCount;
assert.equal((await loadGateway('original','https://unknown.invalid')(request('original'))).status,503);
assert.equal(readCount,before);
const officePath=resolve(officeRoot,'src/app/pages/payments/officeTaxpayerRegistrationProfiles.ts');
let state={uid:adminUid,access:token};
let outage=false,wrongSource=false,changeSession=false;
const client={auth:{getUser:async()=>({data:{user:{id:state.uid,is_anonymous:false}},error:null}),getSession:async()=>({data:{session:{user:{id:state.uid},access_token:state.access}},error:null})}};
const mod={exports:{}};
vm.runInNewContext(transformSync(readFileSync(officePath,'utf8'),{loader:'ts',format:'cjs',target:'es2022'}).code,{
 console,URL,Request,Response,Headers,Map,Set,JSON,Promise,module:mod,exports:mod.exports,
 require(spec){
  if(spec.endsWith('/auditSharedSql'))return {isSharedAuditMode:()=>true,getAuditSqlClient:()=>client};
  if(spec.endsWith('/officeCmsBridge'))return {getOfficeCmsAuthClient:()=>client};
  throw Error('Unexpected Office import '+spec);
 },
 fetch:async(url,options)=>{
  const lane=Object.keys(sourceUrls).find(k=>String(url).startsWith(sourceUrls[k]+'/functions/v1/taxpay-office-registration-profiles'));
  assert.ok(lane,'Unexpected external request');assert.equal(options.cache,'no-store');
  if(lane==='original'&&outage)return new Response('{}',{status:503});
  const result=await gateways[lane](new Request(url,{headers:{...options.headers,origin}}));
  if(changeSession)state.uid='different-office-session';
  if(lane==='original'&&wrongSource){
   const body=await result.json();return Response.json({...body,sourceProject:'v2'});
  }
  return result;
 }
},{filename:officePath,timeout:5000});
const load=mod.exports.getOfficeTaxpayerRegistrations;
assert.equal(typeof load,'function');
const rows=normalize(await load());
const expected=new Map();
for(const lane of ['original','v2'])for(const row of data[lane].profiles){
 const prior=expected.get(row.accountId);
 if(prior){assert.equal(row.tin,prior.tin);assert.deepEqual(row.profile,prior.profile);}
 expected.set(row.accountId,{...row,sourceRecords:[...(prior?.sourceRecords??[]),{sourceProject:lane,revision:row.revision,updatedAt:row.updatedAt}]});
}
assert.deepEqual(rows,[...expected.values()].sort((a,b)=>a.accountId.localeCompare(b.accountId)));
outage=true;await assert.rejects(load(),/source unavailable or mismatched/);outage=false;
wrongSource=true;await assert.rejects(load(),/source unavailable or mismatched/);wrongSource=false;
changeSession=true;await assert.rejects(load(),/Office session changed/);
console.log('PASS: exact Office adapter and both authorized source gateways, independent disposable SQL readback, 24 fields, source revision history, source mismatch/outage denial and stale-session rejection; Auth transport isolated, no hosted access');
