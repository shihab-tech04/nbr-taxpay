import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';
import {transformSync} from 'esbuild';

const source=resolve('supabase/functions/taxpay-guest-beneficiaries/index.ts');
const capability='a'.repeat(43);
const paymentId='11111111-1111-4111-8111-111111111111';

function edge(){
  const calls:Array<{name:string;args:Record<string,unknown>}>=[];
  let handler:((request:Request)=>Promise<Response>)|undefined;
  const module={exports:{}};
  const code=transformSync(readFileSync(source,'utf8'),{loader:'ts',format:'cjs',target:'es2022'}).code;
  const context={
    module,exports:module.exports,console,TextEncoder,TextDecoder,Request,Response,Headers,URL,btoa,atob,
    AbortSignal,crypto:webcrypto,Uint8Array,ArrayBuffer,JSON,Date,Error,Number,Promise,RegExp,structuredClone,
    Deno:{
      env:{get(name:string){
        if(name==='SUPABASE_URL')return 'https://gmuhitmaynfhipcvbvkh.supabase.co';
        if(name==='SUPABASE_SECRET_KEYS')return JSON.stringify({default:'disposable-service-key'});
        return null;
      }},
      serve(callback:(request:Request)=>Promise<Response>){handler=callback;},
    },
    require(spec:string){
      assert.match(spec,/^npm:@supabase\/supabase-js@/);
      return {createClient:()=>({rpc:async(name:string,args:Record<string,unknown>)=>{
        calls.push({name,args});
        return {data:{verified:true},error:null};
      }})};
    },
  };
  vm.runInNewContext(code,context,{filename:source,timeout:5000});
  assert.equal(typeof handler,'function');
  return {calls,handler:handler!};
}

async function post(handler:(request:Request)=>Promise<Response>,body:unknown){
  const response=await handler(new Request('http://127.0.0.1/functions/v1/taxpay-guest-beneficiaries',{
    method:'POST',
    headers:{
      origin:'https://shihab-tech04.github.io',
      'content-type':'application/json',
      'x-taxpay-guest-capability':capability,
    },
    body:JSON.stringify(body),
  }));
  return {status:response.status,payload:await response.json()};
}

test('preview certificate action forwards the owner-scoped parent and event to the SQL RPC',async()=>{
  const {calls,handler}=edge();
  const result=await post(handler,{action:'received-payment-certificate',paymentId,
    eventId:paymentId+':allocation:1'});
  assert.equal(result.status,200);
  assert.deepEqual(result.payload,{success:true,data:{verified:true}});
  assert.equal(calls.length,1);
  assert.equal(calls[0].name,'taxpay_demo_received_payment_certificate');
  assert.equal(calls[0].args.p_payment_id,paymentId);
  assert.equal(calls[0].args.p_event_id,paymentId+':allocation:1');
  assert.equal(typeof calls[0].args.p_capability_hash,'string');
});

test('preview certificate rejects a malformed parent or cross-parent event before SQL',async()=>{
  for(const body of [
    {action:'received-payment-certificate',paymentId:'not-a-uuid'},
    {action:'received-payment-certificate',paymentId,eventId:'22222222-2222-4222-8222-222222222222:allocation:1'},
  ]){
    const {calls,handler}=edge();
    const result=await post(handler,body);
    assert.equal(result.status,400);
    assert.deepEqual(result.payload,{success:false,code:'INVALID_NOTICE_REQUEST'});
    assert.equal(calls.length,0);
  }
});

test('independent notice-state actions forward only the validated state command',async()=>{
  const {calls,handler}=edge();
  const result=await post(handler,{action:'received-notice-state-mark-unread',eventId:paymentId+':allocation:1',offset:0,limit:100});
  assert.equal(result.status,200);
  assert.equal(calls.length,1);
  assert.equal(calls[0].name,'taxpay_demo_received_notice_state');
  assert.equal(calls[0].args.p_action,'mark-unread');
  assert.equal(calls[0].args.p_event_id,paymentId+':allocation:1');
  assert.equal(calls[0].args.p_offset,0);
  assert.equal(calls[0].args.p_limit,100);
});
