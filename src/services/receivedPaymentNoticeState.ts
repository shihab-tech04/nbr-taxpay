import {supabase} from './supabaseClient';
import {TAXPAY_PUBLIC_ENDPOINT} from '../config/publicBackend';
import {activePreviewSession} from './previewAccountSession';
import {loadStoredReceivedPaymentNotices,type StoredReceivedPaymentNotice} from './demoReceivedPaymentNotices';
import {validateAccountReceivedPaymentPage} from './verifiedAccountNoticePage';

export type NoticeState=Readonly<{
 eventId:string;isRead:boolean;acknowledgedAt:string|null;isDismissed:boolean;dismissedAt:string|null;
}>;
export type StatefulReceivedNotice=StoredReceivedPaymentNotice & NoticeState;
type Kind='auth'|'preview';
type Mutation='dismiss'|'mark-read'|'mark-unread';
type Action='list'|Mutation;

export function parseReceivedNoticeState(value:unknown):NoticeState{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid received notice state');
 const row=value as Record<string,unknown>;
 const time=(active:unknown,stamp:unknown)=>typeof active==='boolean'&&
   (active?typeof stamp==='string'&&Number.isFinite(Date.parse(stamp)):stamp===null);
 if(typeof row.eventId!=='string'||!row.eventId||row.eventId.length>200||
   !time(row.isRead,row.acknowledgedAt)||!time(row.isDismissed,row.dismissedAt))
   throw Error('Invalid received notice state');
 return {eventId:row.eventId,isRead:row.isRead as boolean,acknowledgedAt:row.acknowledgedAt as string|null,
   isDismissed:row.isDismissed as boolean,dismissedAt:row.dismissedAt as string|null};
}

/** Keep the shared register's existing strict pagination and row validation.
 * The new state fields are validated independently before any row is rendered. */
export async function loadReceivedNoticeState(requestPage:(offset:number,limit:number)=>Promise<unknown>):Promise<StatefulReceivedNotice[]>{
 const states=new Map<string,NoticeState>();
 const notices=await loadStoredReceivedPaymentNotices(async(offset,limit)=>{
   const value=await requestPage(offset,limit);
   if(!value||typeof value!=='object'||!Array.isArray((value as {items?:unknown}).items))throw Error('Invalid state page');
   for(const item of (value as {items:unknown[]}).items){
     const state=parseReceivedNoticeState(item);
     if(states.has(state.eventId))throw Error('Duplicate received notice state');
     states.set(state.eventId,state);
   }
   return value;
 });
 return notices.map(row=>{
   const state=states.get(row.eventId);
   if(!state||state.isRead!==row.isRead||state.acknowledgedAt!==row.acknowledgedAt)throw Error('Received notice state mismatch');
   return {...row,...state};
 });
}

export function verifyReceivedNoticeMutation(action:Mutation,eventId:string,value:unknown):NoticeState{
 const state=parseReceivedNoticeState(value);
 if(state.eventId!==eventId||(action==='dismiss'&&!state.isDismissed)||
   (action==='mark-read'&&!state.isRead)||(action==='mark-unread'&&state.isRead))
   throw Error('Received notice state change was not verified');
 return state;
}

async function request(kind:Kind,owner:string,action:Action,fields:{eventId?:string;offset?:number;limit?:number}={}):Promise<unknown>{
 const {eventId=null,offset=0,limit=100}=fields;
 if(kind==='auth'){
   const client=supabase;
   if(!client||!owner)throw Error('Sign in to view received payments');
   const {data:before,error:beforeError}=await client.auth.getUser();
   if(beforeError||before.user?.id!==owner)throw Error('Signed-in account changed');
   const {data,error}=await client.rpc('taxpay_account_received_notice_state',{
     p_action:action,p_event_id:eventId,p_offset:offset,p_limit:limit
   });
   const {data:after,error:afterError}=await client.auth.getUser();
   if(error||afterError||after.user?.id!==owner)throw Error('Received notice state unavailable');
   return action==='list'?validateAccountReceivedPaymentPage(data):data;
 }
 const session=activePreviewSession();
 const {url,publishableKey}=TAXPAY_PUBLIC_ENDPOINT;
 if(!session||session.profileId!==owner||!url||!publishableKey)throw Error('Preview account unavailable');
 const response=await fetch(url.replace(/\/$/,'')+'/functions/v1/taxpay-guest-beneficiaries',{
   method:'POST',cache:'no-store',
   headers:{apikey:publishableKey,'content-type':'application/json','x-taxpay-guest-capability':session.capability},
   body:JSON.stringify({action:'received-notice-state-'+action,eventId,offset,limit})
 });
 const payload=await response.json().catch(()=>null);
 const current=activePreviewSession();
 if(!response.ok||payload?.success!==true||!current||current.profileId!==owner||current.capability!==session.capability)
   throw Error('Received notice state unavailable');
 return payload.data;
}

export function listReceivedNoticeState(kind:Kind,owner:string){
 return loadReceivedNoticeState((offset,limit)=>request(kind,owner,'list',{offset,limit}));
}
export async function changeReceivedNoticeState(kind:Kind,owner:string,action:Mutation,eventId:string){
 if(!eventId||eventId.length>200)throw Error('Invalid notice identity');
 return verifyReceivedNoticeMutation(action,eventId,await request(kind,owner,action,{eventId}));
}
