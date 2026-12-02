import { DEMO_USERS, type DemoUserId } from '../data/demoUsers';
import {TAXPAY_PUBLIC_ENDPOINT} from '../config/publicBackend';
import {activePreviewSession} from './previewAccountSession';
import {currentDisconnectedDemoActor,disconnectedDemoModeEnabled} from './disconnectedDemoStory';
import {approveDemoAuthorization,cancelDemoAuthorization,declineDemoAuthorization,effectiveAuthorizationStatus,
  issueDemoAuthorizationCode,loadDemoAuthorizations,requestDemoAuthorization, type DemoAuthorization,
  resendDemoAuthorizationCode,revokeDemoAuthorization,saveDemoAuthorizations} from './demoAuthorizations';
import {sampleTinForUserNumber} from '../data/sampleTinSuggestions';

/** Shared SQL demo consent. Fictional account names are NOT authenticated taxpayer identities. */
export type HostedAuthorizationStatus = 'PENDING' | 'CODE_ISSUED' | 'ACTIVE' | 'DENIED' | 'REVOKED' | 'EXPIRED' | 'CANCELLED';
export type HostedAuthorization = {
  id: string; payerId: DemoUserId; taxpayerId: DemoUserId;
  status: HostedAuthorizationStatus;
  requestedAt: number; codeExpiresAt: number;
  consentCode: string | null; confirmedAt: number | null;
  activeUntil: number | null; attempts: number; revokedAt: number | null;
  codeSentAt?: number | null; codeResends?: number;
};

const API = TAXPAY_PUBLIC_ENDPOINT.url.replace(/\/$/,'')+'/functions/v1/demo-story1-taxpay';
const headers={apikey:TAXPAY_PUBLIC_ENDPOINT.publishableKey};
function verifiedHeaders(actor:DemoUserId):Record<string,string>{
  const session=activePreviewSession();
  if(!session||session.profileId!==actor)
    throw new Error('Sign in to the selected demo account to manage its authorizations.');
  return {...headers,'x-taxpay-guest-capability':session.capability};
}
function disconnectedActor(actor:DemoUserId):DemoUserId{
  const current=currentDisconnectedDemoActor();
  if(!disconnectedDemoModeEnabled()||current?.kind!=='account'||current.id!==actor||
    !Object.prototype.hasOwnProperty.call(DEMO_USERS,actor))
    throw new Error('Sign in to the selected demo account to manage its authorizations.');
  return actor;
}
function fourDigitCode():string{
  const values=new Uint32Array(1);crypto.getRandomValues(values);
  return String(1000+(values[0]%9000));
}
function localAuthorizationRows(actor:DemoUserId):HostedAuthorization[]{
  return loadDemoAuthorizations().filter(row=>(row.payerId===actor||row.taxpayerId===actor)&&!row.deletedBy?.includes(actor)).map(row=>{
    const status=effectiveAuthorizationStatus(row);
    return {id:row.id,payerId:row.payerId,taxpayerId:row.taxpayerId,status,
      requestedAt:row.requestedAt,codeExpiresAt:row.codeExpiresAt,
      consentCode:row.taxpayerId===actor&&status==='CODE_ISSUED'?row.consentCode:null,
      confirmedAt:row.confirmedAt,activeUntil:row.activeUntil,attempts:row.attempts,revokedAt:row.revokedAt,
      codeSentAt:row.codeSentAt??null,codeResends:row.codeResends??0};
  }).sort((a,b)=>b.requestedAt-a.requestedAt||a.id.localeCompare(b.id));
}
function localAuthorizationAction(actor:DemoUserId,action:AuthorizationAction,
 options:{id?:string;tin?:string;code?:string}={}){
  let records=loadDemoAuthorizations();
  let result:{id:string;status:HostedAuthorizationStatus;consentCode?:string|null;attempts:number};
  const record=options.id?records.find(row=>row.id===options.id):undefined;
  const save=(next:DemoAuthorization[],id:string,consentCode?:string|null)=>{
    records=next;saveDemoAuthorizations(records);
    const updated=records.find(row=>row.id===id);
    if(!updated)throw Error('Authorization record unavailable');
    result={id,status:effectiveAuthorizationStatus(updated),...(consentCode!==undefined?{consentCode}:{}),attempts:updated.attempts};
  };
  switch(action){
    case 'request':{
      const tin=options.tin?.trim()??'';
      const taxpayer=userIdForHostedTin(tin);
      if(!taxpayer)throw Error('A supported fictional taxpayer TIN is required.');
      const code=fourDigitCode();
      records=requestDemoAuthorization(records,actor,taxpayer,code,Date.now());
      const created=records[0];
      records=records.map(row=>row.id===created.id?{...row,codeSentAt:null,codeResends:0}:row);
      save(records,created.id,null);result={...result!,status:'PENDING'};
      break;
    }
    case 'accept':{
      if(!record||record.taxpayerId!==actor||effectiveAuthorizationStatus(record)!=='PENDING')throw Error('This request is no longer available.');
      const code=fourDigitCode();
      save(issueDemoAuthorizationCode(records,actor,record.id,code),record.id,code);
      break;
    }
    case 'confirm':{
      if(!record||record.payerId!==actor||record.status!=='CODE_ISSUED')throw Error('This authorization code is not available to this account.');
      save(approveDemoAuthorization(records,record.taxpayerId,record.id,options.code??''),record.id,null);
      break;
    }
    case 'decline':{
      if(!record||record.taxpayerId!==actor)throw Error('Only the taxpayer can decline this request.');
      save(declineDemoAuthorization(records,actor,record.id),record.id,null);
      break;
    }
    case 'revoke':{
      if(!record||record.taxpayerId!==actor)throw Error('Only the authorizing taxpayer can remove an active authorization.');
      save(revokeDemoAuthorization(records,actor,record.id),record.id,null);
      break;
    }
    case 'resend':{
      if(!record||record.payerId!==actor)throw Error('Only the requester can resend this code.');
      save(resendDemoAuthorizationCode(records,actor,record.id,fourDigitCode()),record.id,null);
      break;
    }
    case 'delete':{
      if(!record||![record.payerId,record.taxpayerId].includes(actor))throw Error('Authorization record unavailable.');
      const cancelled=cancelDemoAuthorization(records,actor,record.id);
      save(cancelled.map(row=>row.id!==record.id?row:{...row,
        deletedBy:[...new Set([...(row.deletedBy??[]),actor])]}),record.id,null);
      break;
    }
  }
  return result!;
}
type ResponseEnvelope<T>={success?:boolean;data?:T;error?:string;requestId?:string;mirrored?:boolean};
export class AuthorizationSyncError extends Error {
  constructor(public readonly requestId: string) {
    super('Korbritto saved this request, but Office synchronization is pending. Please retry sync.');
  }
}
async function unwrap<T>(response:Response):Promise<T>{
  let payload:ResponseEnvelope<T>;
  try {payload=await response.json() as ResponseEnvelope<T>;}
  catch {throw Error('Authorization service is unavailable.');}
  if(payload.success&&payload.data!==undefined)return payload.data;
  if(payload.error==='OFFICE_SYNC_PENDING'&&payload.requestId)throw new AuthorizationSyncError(payload.requestId);
  throw Error((payload.error??'AUTHORIZATION_UNAVAILABLE').replaceAll('_',' '));
}
export const getHostedAuthorizations=async(actor:DemoUserId):Promise<HostedAuthorization[]>=>{
  if(disconnectedDemoModeEnabled())return localAuthorizationRows(disconnectedActor(actor));
  const response=await fetch(`${API}/authorizations?actor=${encodeURIComponent(actor)}`,{cache:'no-store',headers:verifiedHeaders(actor)});
  const data=await unwrap<HostedAuthorization[]>(response);
  if(!Array.isArray(data))throw Error('Invalid authorization response');
  return data;
};
export type AuthorizationAction='request'|'accept'|'confirm'|'decline'|'revoke'|'resend'|'delete';
export async function performHostedAuthorization(actor:DemoUserId,action:AuthorizationAction,
  options:{id?:string;tin?:string;code?:string}={}):Promise<{id:string;status:HostedAuthorizationStatus;consentCode?:string|null;attempts:number}> {
  if(disconnectedDemoModeEnabled())return localAuthorizationAction(disconnectedActor(actor),action,options);
  const response=await fetch(API+'/authorizations',{
    method:'POST',headers:{...verifiedHeaders(actor),'Content-Type':'application/json'},
    body:JSON.stringify({actor,action,...options}),
  });
  return unwrap(response);
}
export async function retryHostedAuthorizationSync(requestId:string,actor:DemoUserId):Promise<void>{
  if(disconnectedDemoModeEnabled())throw Error('Office synchronization is unavailable in the browser demo.');
  const response=await fetch(API+'/authorizations/sync',{
    method:'POST',headers:{...verifiedHeaders(actor),'Content-Type':'application/json'},body:JSON.stringify({id:requestId,actor}),
  });
  await unwrap(response);
}
export function userIdForHostedTin(tin:string):DemoUserId|null{
  const normalized=tin.trim();
  const pair=Object.entries(DEMO_USERS).find(([id,person])=>person.tin===normalized||
    sampleTinForUserNumber(Number(id.slice(4)))===normalized);
  return pair?pair[0] as DemoUserId:null;
}
export function activeAuthorizationFor(
  records:HostedAuthorization[],payer:DemoUserId,beneficiary:DemoUserId
):HostedAuthorization|undefined{
  return records.find(r=>r.payerId===payer&&r.taxpayerId===beneficiary&&r.status==='ACTIVE');
}
