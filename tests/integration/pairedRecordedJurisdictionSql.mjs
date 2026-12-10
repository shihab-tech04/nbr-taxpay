// Additional exact-pair contract check in the existing G05 disposable lane.
// Read-only assertions: no test writes to payment, correction or identity rows.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const source=process.env.WS3_TAXPAYER_DB_URL,office=process.env.WS3_OFFICE_DB_URL;
assert.ok(source&&office);
for(const db of [source,office])assert.ok(['127.0.0.1','localhost'].includes(new URL(db).hostname));
assert.notEqual(new URL(source).port,new URL(office).port);
const t=x=>"'"+String(x).replaceAll("'","''")+"'";
const j=x=>t(JSON.stringify(x))+'::jsonb';
function sql(db,statement){
  const r=spawnSync('psql',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-d',db],{input:statement,encoding:'utf8',timeout:60000});
  if(r.status!==0)throw Error('Recorded jurisdiction disposable check: '+r.stderr.slice(-2000));
  return JSON.parse(r.stdout.trim().split('\n').filter(Boolean).at(-1));
}
const cases=[
  [source,'taxpay_guest_private'],[office,'payment_sync'],
];
const multi={
  taxpayerTin:'111111111111',payerTin:'111111111111',taxCircle:'Parent',
  allocations:[
    {allocationId:'a',taxpayerTin:'111111111111',taxZone:'Zone A',taxRange:'Range A',taxCircle:'Circle A'},
    {allocationId:'b',taxpayerTin:'222222222222',taxZone:'Zone B',taxRange:'Range B',taxCircle:'Circle B'},
  ],
  receiptSnapshot:{taxCircle:'Parent',allocationItems:[
    {allocationId:'a',taxpayerTin:'111111111111'},
    {allocationId:'b',taxpayerTin:'222222222222'},
  ]},
};
const missing=structuredClone(multi);delete missing.allocations[1].taxCircle;
const mismatch=structuredClone(multi);mismatch.receiptSnapshot.allocationItems[1].allocationId='a';
const conflict=structuredClone(multi);conflict.receiptSnapshot.allocationItems[1].taxCircle='Wrong';
const unavailable=structuredClone(multi);unavailable.allocations[1].jurisdictionSource='UNAVAILABLE';
const receiptOnly=structuredClone(multi);delete receiptOnly.allocations[1].taxRange;receiptOnly.receiptSnapshot.allocationItems[1].taxRange='Range B';
const self={taxpayerTin:'111111111111',payerTin:'111111111111',taxCircle:'Original'};
const behalf={...self,payerTin:'222222222222',payerMode:'OTHER'};
const fixtureCases=[
  [multi,0,'taxCircle','Circle A'],[multi,1,'taxCircle','Circle B'],
  [multi,1,'taxZone','Zone B'],[multi,1,'taxRange','Range B'],
  [missing,1,'taxCircle',''],[mismatch,1,'taxCircle',''],[conflict,1,'taxCircle',''],
  [unavailable,1,'taxCircle',''],[receiptOnly,1,'taxRange','Range B'],
  [multi,2,'taxCircle',''],[self,0,'taxCircle','Original'],[behalf,0,'taxCircle',''],
];
for(const [db,schema] of cases){
  for(const [d,i,k,expected] of fixtureCases){
    assert.equal(sql(db,'select to_jsonb('+schema+'.recorded_allocation_jurisdiction('+j(d)+','+i+','+t(k)+'));'),expected);
  }
}
// Reuse the actual versioned donor payment previously submitted through the
// disposable Edge APIs in pairedTaxpayerOfficeEdgeSql, not a fake mirrored row.
const stored=sql(source,"SELECT jsonb_build_object('id',id,'data',data) FROM demo_payment.story_payments WHERE service_code='GIFT_TAX' AND status='SIMULATED_SUCCESS' AND data#>>'{details,recipientIdentitySnapshot,version}'='1' ORDER BY created_at DESC LIMIT 1;");
assert.ok(stored?.id&&stored.data?.details?.recipientIdentitySnapshot);
assert.deepEqual(sql(office,'SELECT data FROM demo_payment.story_payments WHERE id='+t(stored.id)+'::uuid;'),stored.data);
for(const [db,schema] of cases){
  for(const [key,value] of [['taxZone','Taxes Zone 3'],['taxRange','Range-3'],['taxCircle','circle-3']]){
    assert.equal(sql(db,'SELECT to_jsonb('+schema+'.recorded_allocation_jurisdiction(data->\'details\',0,'+t(key)+')) FROM demo_payment.story_payments WHERE id='+t(stored.id)+'::uuid;'),value);
  }
  assert.equal(sql(db,"SELECT has_function_privilege('anon','"+schema+".recorded_allocation_jurisdiction(jsonb,integer,text)','EXECUTE')::text::jsonb;"),false);
  assert.equal(sql(db,"SELECT has_function_privilege('authenticated','"+schema+".recorded_single_recipient_identity(jsonb)','EXECUTE')::text::jsonb;"),false);
}
console.log('PASS exact paired Taxpayer/Office recorded jurisdiction: 24 independent fixture assertions, actual versioned donor source and mirror, all three jurisdiction fields, private helper grants');
