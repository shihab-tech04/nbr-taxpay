import test from 'node:test';
import assert from 'node:assert/strict';
import {getHostedAuthorizations,performHostedAuthorization} from '../src/services/hostedDemoAuthorizations';

function memoryStorage(){
  const rows=new Map<string,string>();
  return {getItem:(key:string)=>rows.get(key)??null,setItem:(key:string,value:string)=>{rows.set(key,value);},
    removeItem:(key:string)=>{rows.delete(key);}};
}

test('disconnected authorization keeps the existing accept-and-confirm roles without network access',async()=>{
  const oldDisabled=process.env.VITE_SUPABASE_DISABLED,oldFetch=globalThis.fetch;
  const oldWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
  const sessionStorage=memoryStorage(),localStorage=memoryStorage(),calls:string[]=[];
  process.env.VITE_SUPABASE_DISABLED='true';
  Object.defineProperty(globalThis,'window',{configurable:true,value:{sessionStorage,localStorage,dispatchEvent:()=>true}});
  sessionStorage.setItem('taxpay-taxpayer-preview-user','user1');
  globalThis.fetch=(async(input:RequestInfo|URL)=>{calls.push(String(input));throw Error('offline authorization must not call fetch');}) as typeof fetch;
  try{
    const requested=await performHostedAuthorization('user1','request',{tin:'2222222222222'});
    assert.equal(requested.status,'PENDING');assert.equal(requested.consentCode,null);
    const payerPending=(await getHostedAuthorizations('user1')).find(row=>row.id===requested.id);
    assert.equal(payerPending?.consentCode,null);

    sessionStorage.setItem('taxpay-taxpayer-preview-user','user2');
    const recipientPending=(await getHostedAuthorizations('user2')).find(row=>row.id===requested.id);
    assert.equal(recipientPending?.status,'PENDING');
    const issued=await performHostedAuthorization('user2','accept',{id:requested.id});
    assert.equal(issued.status,'CODE_ISSUED');assert.match(issued.consentCode??'',/^\d{4}$/);
    const recipientCode=(await getHostedAuthorizations('user2')).find(row=>row.id===requested.id)?.consentCode;
    assert.equal(recipientCode,issued.consentCode);

    sessionStorage.setItem('taxpay-taxpayer-preview-user','user1');
    const payerCode=(await getHostedAuthorizations('user1')).find(row=>row.id===requested.id)?.consentCode;
    assert.equal(payerCode,null);
    const active=await performHostedAuthorization('user1','confirm',{id:requested.id,code:recipientCode??''});
    assert.equal(active.status,'ACTIVE');assert.equal(active.consentCode,null);

    sessionStorage.setItem('taxpay-taxpayer-preview-user','user2');
    const revoked=await performHostedAuthorization('user2','revoke',{id:requested.id});
    assert.equal(revoked.status,'REVOKED');
    await performHostedAuthorization('user2','delete',{id:requested.id});
    assert.equal((await getHostedAuthorizations('user2')).some(row=>row.id===requested.id),false);

    sessionStorage.setItem('taxpay-taxpayer-preview-user','user1');
    const retainedAudit=(await getHostedAuthorizations('user1')).find(row=>row.id===requested.id);
    assert.equal(retainedAudit?.status,'REVOKED');
    assert.deepEqual(calls,[]);
  }finally{
    globalThis.fetch=oldFetch;
    if(oldDisabled===undefined)delete process.env.VITE_SUPABASE_DISABLED;else process.env.VITE_SUPABASE_DISABLED=oldDisabled;
    if(oldWindow)Object.defineProperty(globalThis,'window',oldWindow);else Reflect.deleteProperty(globalThis,'window');
  }
});
