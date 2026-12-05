import {supabase} from './supabaseClient';
import {TAXPAY_PUBLIC_ENDPOINT} from '../config/publicBackend';
import {activePreviewSession} from './previewAccountSession';
import {validCertificateTransactionId} from './transactionId';
import {assertRecipientCertificateScope} from './receivedPaymentCertificateScope';
import type {ReceivedPaymentCard} from './receivedPaymentNotificationCards';
import type {ChallanReceipt} from '../types/tax';
import {canViewPaymentCertificate} from './paymentCertificateModel';
import {verifiedCorrectionAttributions} from '../contracts/correctionAttributionReadback';

function verifiedReceipt(value:unknown,card:ReceivedPaymentCard,authenticated=false):ChallanReceipt|null {
  // null means a verified eligible notice has no reconciled certificate.
  // A failed request, malformed response or ownership denial is NOT null.
  if(value===null)return null;
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid certificate response');
  const receipt=value as ChallanReceipt;
  assertRecipientCertificateScope(card,receipt,authenticated);
  if(!canViewPaymentCertificate(receipt))throw Error('Recipient certificate is not verified');
  const verified=verifiedCorrectionAttributions(receipt.correctionAttributions,receipt);
  return verified===undefined?receipt:{...receipt,correctionAttributions:verified};
}

export async function loadAuthenticatedRecipientCertificate(ownerUid:string,card:ReceivedPaymentCard,eventId?:string):Promise<ChallanReceipt|null>{
  const client=supabase;
  if(!client||!ownerUid||!validCertificateTransactionId(card.paymentId))throw Error('Invalid recipient certificate request');
  const {data:before,error:beforeError}=await client.auth.getUser();
  if(beforeError||before.user?.id!==ownerUid)throw Error('Signed-in account changed');
  const {data,error}=await client.rpc('taxpay_account_received_payment_certificate',{p_payment_id:card.paymentId,...(eventId?{p_event_id:eventId}:{})});
  if(error)throw Error('Recipient certificate unavailable');
  const {data:after,error:afterError}=await client.auth.getUser();
  if(afterError||after.user?.id!==ownerUid)throw Error('Signed-in account changed');
  return verifiedReceipt(data,card,true);
}

export async function loadPreviewRecipientCertificate(profileId:string,card:ReceivedPaymentCard,eventId?:string):Promise<ChallanReceipt|null>{
  const session=activePreviewSession();
  if(!session||session.profileId!==profileId||!validCertificateTransactionId(card.paymentId))
    throw Error('Invalid recipient certificate request');
  const {url,publishableKey}=TAXPAY_PUBLIC_ENDPOINT;
  if(!url||!publishableKey)throw Error('Recipient certificate unavailable');
  const response=await fetch(url.replace(/\/$/,'')+'/functions/v1/taxpay-guest-beneficiaries',{
    method:'POST',cache:'no-store',
    headers:{apikey:publishableKey,'content-type':'application/json','x-taxpay-guest-capability':session.capability},
    body:JSON.stringify({action:'received-payment-certificate',paymentId:card.paymentId,...(eventId?{eventId}:{})})
  });
  const payload=await response.json().catch(()=>null);
  const current=activePreviewSession();
  if(!current||current.profileId!==profileId||current.capability!==session.capability)
    throw Error('Preview account changed');
  if(!response.ok||payload?.success!==true||!Object.hasOwn(payload,'data'))
    throw Error('Recipient certificate unavailable');
  return verifiedReceipt(payload.data,card);
}
