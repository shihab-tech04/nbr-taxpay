import {supabase} from './supabaseClient';

/** Nonfinancial account actions only. Never record taxpayer IDs, amounts,
 * names, credentials, payment results, Treasury status, or tax liability. */
export type AccountActivityType =
  | 'PAGE_OPENED'
  | 'LANGUAGE_CHANGED'
  | 'BENEFICIARY_LIST_SELECTED'
  | 'PAYMENT_STARTED'
  | 'PROFILE_SAVED';

export type AccountActivityItem = {
  id:string;
  owner_uid:string;
  event_type:AccountActivityType;
  route:string|null;
  occurred_at:string;
};

const allowedTypes:ReadonlySet<string>=new Set([
  'PAGE_OPENED','LANGUAGE_CHANGED','BENEFICIARY_LIST_SELECTED',
  'PAYMENT_STARTED','PROFILE_SAVED'
]);
const safeRoute=/^[a-z_]{1,64}$/;
const recentEvents=new Map<string,number>();
const pendingEvents=new Map<string,Promise<void>>();

import {activityCursorFilter,buildActivityPage,ACTIVITY_PAGE_SIZE,type AccountActivityCursor,type AccountActivityPage} from './accountActivityPage';
export type {AccountActivityCursor,AccountActivityPage} from './accountActivityPage';

export function accountActivityIsSafe(type:string,route:string|null):boolean {
  return allowedTypes.has(type) && (route===null || (typeof route==='string' && safeRoute.test(route)));
}

async function currentOwner(ownerUid:string):Promise<void>{
  const db=supabase;
  if(!db)throw new Error('Account activity storage unavailable.');
  const {data,error}=await db.auth.getUser();
  if(error||data.user?.id!==ownerUid)throw new Error('Account session changed.');
}

/** Save a small, nonfinancial activity entry for the currently signed-in owner.
 * RLS independently enforces the same owner when the row is written. */
export async function recordAccountActivity(
  ownerUid:string|null|undefined,
  eventType:AccountActivityType,
  route:string|null=null
):Promise<void>{
  if(!ownerUid||!accountActivityIsSafe(eventType,route))return;
  const key=`${ownerUid}:${eventType}:${route??''}`;
  const now=Date.now();
  const last=recentEvents.get(key);
  if(last!==undefined&&now-last<900){await currentOwner(ownerUid);return;}
  const pending=pendingEvents.get(key);
  if(pending){await pending;await currentOwner(ownerUid);return;}
  const write=async()=>{
    const db=supabase;
    if(!db)throw new Error('Account activity storage unavailable.');
    await currentOwner(ownerUid);
    const {data:inserted,error:insertError}=await db.from('taxpay_account_activity')
      .insert({owner_uid:ownerUid,event_type:eventType,route})
      .select('id,owner_uid,event_type,route,occurred_at').single();
    if(insertError)throw insertError;
    await currentOwner(ownerUid);
    if(inserted?.owner_uid!==ownerUid||inserted.event_type!==eventType||
       inserted.route!==route||!Number.isFinite(Date.parse(inserted.occurred_at)))
      throw new Error('Account activity write could not be confirmed.');
    recentEvents.set(key,Date.now());
  };
  const operation=write();
  pendingEvents.set(key,operation);
  try{await operation;}finally{if(pendingEvents.get(key)===operation)pendingEvents.delete(key);}
}

/** Owner-only keyset page; preserve full timestamp precision and break ties by UUID. */
export async function loadAccountActivityPage(ownerUid:string,cursor:AccountActivityCursor|null=null):Promise<AccountActivityPage>{
  const db=supabase;
  if(!db)throw new Error('Account activity storage unavailable.');
  const filter=cursor?activityCursorFilter(cursor):null;
  await currentOwner(ownerUid);
  let query=db.from('taxpay_account_activity')
    .select('id,owner_uid,event_type,route,occurred_at')
    .eq('owner_uid',ownerUid).order('occurred_at',{ascending:false}).order('id',{ascending:false})
    .limit(ACTIVITY_PAGE_SIZE+1);
  if(filter)query=query.or(filter);
  const {data,error}=await query;
  if(error)throw error;
  await currentOwner(ownerUid);
  return buildActivityPage(data,ownerUid,cursor,accountActivityIsSafe);
}

/** Existing recent-only consumers retain the same first-page contract. */
export async function loadAccountActivities(ownerUid:string):Promise<AccountActivityItem[]>{
  return (await loadAccountActivityPage(ownerUid)).rows;
}
