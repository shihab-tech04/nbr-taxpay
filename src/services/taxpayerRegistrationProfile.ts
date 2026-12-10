import {TAXPAY_PUBLIC_ENDPOINT} from '../config/publicBackend';
import {activePreviewSession} from './previewAccountSession';
import {supabase} from './supabaseClient';
import type {TaxpayerTinProfile} from '../contracts/taxpayerTinProfile';
import {parseOwnerRegistrationRow} from './authenticatedRegistrationProfile';

export type RegistrationProfileSnapshot={
  accountId:string;tin:string;profile:TaxpayerTinProfile;revision:number;updatedAt:string;
};
/** Use the same exact 24-field and source validation for both authorized
 * registration response shapes. A profile record is not payment authorization. */
export function parseRegistrationProfileSnapshot(data:unknown,accountId:string):RegistrationProfileSnapshot {
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid registration profile');
  const record=data as Record<string,unknown>;
  const profile=parseOwnerRegistrationRow({account_id:record.accountId,tin:record.tin,profile:record.profile,
    revision:record.revision,updated_at:record.updatedAt},accountId);
  return {accountId,tin:profile.tin,profile,revision:record.revision as number,updatedAt:record.updatedAt as string};
}

/** One SQL-owned record, never inferred from a typed TIN or payment reference. */
export async function loadTaxpayerRegistrationProfile(accountId:string):Promise<RegistrationProfileSnapshot|null> {
  const preview=activePreviewSession();
  if(preview){
    if(preview.profileId!==accountId) throw Error('Preview account changed');
    const {url,publishableKey}=TAXPAY_PUBLIC_ENDPOINT;
    if(!url||!publishableKey)throw Error('Registration profile source unavailable');
    const result=await fetch(url.replace(/\/$/,'')+'/functions/v1/taxpay-guest-beneficiaries',{
      method:'POST',cache:'no-store',
      headers:{apikey:publishableKey,'content-type':'application/json','x-taxpay-guest-capability':preview.capability},
      body:JSON.stringify({action:'demo-registration',profileId:accountId}),
    });
    const body=await result.json().catch(()=>null) as {success?:boolean;data?:unknown}|null;
    if(!result.ok || body?.success!==true)throw Error('Registration profile read failed');
    const current=activePreviewSession();
    if(current?.profileId!==accountId||current.capability!==preview.capability||
       current.paymentSessionId!==preview.paymentSessionId)throw Error('Preview account changed');
    return body.data===null?null:parseRegistrationProfileSnapshot(body.data,accountId);
  }
  if(!supabase)throw Error('Registration profile SQL unavailable');
  const {data:user,error:authError}=await supabase.auth.getUser();
  if(authError||!user.user)throw Error('Sign in to view your registration profile');
  const bound=await supabase.rpc('sim_my_taxpayer_profile');
  if(bound.error || bound.data!==accountId)throw Error('Registration profile account mismatch');
  const result=await supabase.from('taxpay_taxpayer_registration_profiles')
    .select('account_id,tin,profile,revision,updated_at').eq('account_id',accountId).maybeSingle();
  if(result.error)throw Error('Registration profile SQL read failed');
  const {data:stillCurrent,error:changed}=await supabase.auth.getUser();
  if(changed||stillCurrent.user?.id!==user.user.id)throw Error('Registration profile account changed');
  if(!result.data)return null;
  return parseRegistrationProfileSnapshot({accountId:result.data.account_id,tin:result.data.tin,profile:result.data.profile,
    revision:result.data.revision,updatedAt:result.data.updated_at},accountId);
}
