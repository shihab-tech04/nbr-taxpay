import type {ChallanReceipt} from '../types/tax';
import type {GiftTaxPaymentInput,GiftTaxSimulationMethod,GiftTaxPaymentOutcome} from './giftTaxPaymentGateway';
import {getStorySessionId,persistSimulatedPayment,type StoryPaymentInput} from './simulatedPaymentStory';
import {getConfirmedReceipt} from './confirmedPaymentCertificate';
import {activePreviewSession,GIFT_PENDING_SESSION_KEY,type PreviewSession} from './previewAccountSession';
import {sampleTinForUserNumber} from '../data/sampleTinSuggestions';
import {demoTaxpayerFixtureForTin} from '../data/demoTaxpayerCatalogue';
import type {SimulationUser} from '../contracts/paymentSimulationContract';
import {openDisconnectedDemoRepository,type DemoActor,type DemoLifecycle,type DemoLocalIntent,type DemoLocalTransaction} from './disconnectedDemoRepository';
import {estimateGiftTax} from './giftTaxEstimate';
import {giftTaxAssessmentYear} from './giftTaxDate';
import {parseSingleRecipientSnapshot,singleRecipientFields} from '../contracts/singleRecipientPaymentIdentity';

/** Existing immutable Story 1 parent and Office outbox; no real funds or official credit. */
export function giftTaxStoryInput(input:GiftTaxPaymentInput,method:GiftTaxSimulationMethod,
 sessionId:string,profileId:string|null):StoryPaymentInput {
 const minor=input.estimatedTaxMinor;
 if(!Number.isSafeInteger(minor)||minor<=0||Math.round((estimateGiftTax(input.giftAmountMinor/100)??-1)*100)!==minor)
  throw Error('INVALID_GIFT_AMOUNT');
 if(!/^\d{12}$/.test(input.donor.tin)||!/^\d{12}$/.test(input.donee.tin)||input.donor.tin===input.donee.tin)
  throw Error('INVALID_GIFT_PARTIES');
 const {donor,donee,giftAmountMinor,estimatedTaxMinor,giftDate,description,remarks}=input;
 const giftDetails={donor,donee,giftAmountMinor,estimatedTaxMinor,giftDate,description,remarks};
 const ownTin=profileId?sampleTinForUserNumber(Number(profileId.slice(4))):null;
 const payerMode=profileId?(ownTin===donor.tin?'SELF':'OTHER'):
  (input.declaredRole==='donor'&&input.payer?.tin===donor.tin?'SELF':'OTHER');
 const reference='SIM-GIFT-'+input.idempotencyKey;
 const assessmentYear=giftTaxAssessmentYear(giftDate);
 if(assessmentYear===null)throw Error('INVALID_GIFT_DATE');
 const line={headId:0,economicCode:'SIM-GIFT',headNameEn:'Gift Tax',taxAmount:minor/100,
  penaltyAmount:0,surchargeAmount:0,interestAmount:0,totalAmount:minor/100};
 const fixture=demoTaxpayerFixtureForTin(donor.tin);
 const jurisdiction=input.donorJurisdiction??(fixture?{
  zone:fixture.jurisdiction.taxZone,circle:fixture.jurisdiction.taxCircle,
  range:fixture.jurisdiction.taxRange,source:'DEMO_FIXTURE' as const,
 }:undefined);
 const recorded=input.recipientIdentitySnapshot===undefined?null:parseSingleRecipientSnapshot(input.recipientIdentitySnapshot);
 if(input.recipientIdentitySnapshot!==undefined&&(!recorded||recorded.taxpayerTin!==donor.tin||recorded.taxpayerName!==donor.name))
  throw Error('INVALID_GIFT_RECIPIENT_IDENTITY');
 const recordedFields=recorded?singleRecipientFields(recorded):{};
 const receiptSnapshot:ChallanReceipt={
  id:reference,challanNo:reference,tokenNumber:'SIMULATION',paymentCategory:'GIFT_TAX',assessmentYear,
  payerName:input.payer?.name??'',payerTin:ownTin??input.payer?.tin??'',
  taxpayerName:donor.name,taxpayerTin:donor.tin,receiptMobile:input.payer?.phone??'',receiptEmail:input.payer?.email??'',
  noticeReference:input.payer?.noticeReference??'',paymentRemarks:remarks,giftDetails,isRepresentativePayment:false,
  taxZone:jurisdiction?.zone??'—',taxCircle:jurisdiction?.circle??'—',isWithholding:false,items:[line],totalAmount:minor/100,
  paymentMethod:method,gatewayTransactionId:reference,treasuryStatus:'INITIATED',taxCreditStatus:'NOT_APPLICABLE',
  createdAt:giftDate+'T00:00:00.000Z',isSimulatedDemo:true,
  ...recordedFields,
 };
 return {idempotencyKey:input.idempotencyKey,sessionId,service:'GIFT_TAX',amountMinor:minor,details:{
  sampleOnly:true,payerMode,payerName:receiptSnapshot.payerName,payerTin:receiptSnapshot.payerTin,
  taxpayerName:donor.name,taxpayerTin:donor.tin,assessmentYear,receiptReference:reference,
  receiptMobile:receiptSnapshot.receiptMobile,receiptEmail:receiptSnapshot.receiptEmail,
  noticeReference:receiptSnapshot.noticeReference,challanRemarks:remarks,paymentMethod:method,
  giftDetails,lines:[line],receiptSnapshot,...recordedFields,
 }};
}
export type PendingGiftTax={profileId:string|null;sessionId:string;input:GiftTaxPaymentInput;method:GiftTaxSimulationMethod;phase?:'bank'|'sync'|'complete'|'failed'};
const GUEST_GIFT_SESSION_KEY='taxpay.gift-tax.guest-recovery.v1';
function explicitDisconnectedMode():boolean{
 const configured=import.meta.env?.VITE_SUPABASE_DISABLED??(typeof process==='undefined'?undefined:process.env.VITE_SUPABASE_DISABLED);
 return (configured??'').trim().toLowerCase()==='true';
}
/** Guest SQL persistence remains the established connected path. The explicit
 * disconnected build uses the shared browser-local versioned demo repository. */
export const giftGuestPersistenceEnabled=!explicitDisconnectedMode();
export const giftTaxDisconnectedDemoEnabled=explicitDisconnectedMode;
export type GiftTaxDisconnectedRepository=ReturnType<typeof openDisconnectedDemoRepository>;
const methods=new Set<GiftTaxSimulationMethod>(['BKASH','NAGAD','ROCKET','SONALI_E_SHEBA','A_CHALLAN_CARD','BEFTN_RTGS','INTERNET_BANKING','VISA','MASTERCARD','BANK_BRANCH','SIMULATED']);

/** Project a Gift Tax liability into WS05's shared, versioned demo contract.
 * Only the known donor fixture can receive a notice; payer identity is supplied
 * separately from the active demo account or opaque guest session. */
export function giftTaxDisconnectedIntent(input:GiftTaxPaymentInput):DemoLocalIntent{
 const year=giftTaxAssessmentYear(input.giftDate);
 if(!year||!Number.isSafeInteger(input.estimatedTaxMinor)||input.estimatedTaxMinor<=0)
  throw Error('INVALID_GIFT_TAX_DEMO_INTENT');
 const fixture=demoTaxpayerFixtureForTin(input.donor.tin);
 const recorded=input.recipientIdentitySnapshot===undefined?null:parseSingleRecipientSnapshot(input.recipientIdentitySnapshot);
 if(input.recipientIdentitySnapshot!==undefined&&(!recorded||recorded.taxpayerTin!==input.donor.tin||recorded.taxpayerName!==input.donor.name))
  throw Error('INVALID_GIFT_RECIPIENT_IDENTITY');
 const jurisdiction=recorded?{zone:recorded.taxZone??null,circle:recorded.taxCircle??null,range:recorded.taxRange??null}:
  input.donorJurisdiction??(fixture?{
  zone:fixture.jurisdiction.taxZone,circle:fixture.jurisdiction.taxCircle,range:fixture.jurisdiction.taxRange,
 }:null);
 return {idempotencyKey:input.idempotencyKey,reference:'SIM-GIFT-'+input.idempotencyKey,service:'GIFT_TAX',allocations:[{
  id:'gift-tax:'+input.idempotencyKey,recipient:fixture?.user.id??null,headId:null,economicCode:'SIM-GIFT',
  assessmentYear:year,amountMinor:input.estimatedTaxMinor,zone:jurisdiction?.zone??null,
  circle:jurisdiction?.circle??null,range:jurisdiction?.range??null,
 }]};
}

/** Testable state transition around the WS05 adapter; retries reuse the original
 * immutable intent and never create a second transaction for the same actor/key. */
export function recordGiftTaxDisconnectedAttempt(repository:GiftTaxDisconnectedRepository,input:GiftTaxPaymentInput,
 method:GiftTaxSimulationMethod,target:DemoLifecycle,sessionId=getStorySessionId(),profileId=activePreviewSession()?.profileId??null):DemoLocalTransaction{
 giftTaxStoryInput(input,method,sessionId,profileId);
 let tx=repository.begin(giftTaxDisconnectedIntent(input),method);
 if(tx.status==='COMPLETED'||tx.status==='CANCELLED')return tx;
 if(tx.status==='FAILED'&&(target==='INITIATED'||target==='COMPLETED'))
  tx=repository.transition(tx.id,'INITIATED',method);
 if(tx.status==='INITIATED'&&target!=='INITIATED')tx=repository.transition(tx.id,target);
 return tx;
}

function disconnectedActor(preview:PreviewSession|null,sessionId:string):DemoActor{
 return preview?{kind:'account',id:preview.profileId as SimulationUser}:{kind:'guest',id:sessionId};
}
function openGiftTaxDisconnectedRepository(preview:PreviewSession|null,sessionId:string):GiftTaxDisconnectedRepository{
 const actor=disconnectedActor(preview,sessionId);
 return openDisconnectedDemoRepository(()=>{
  const current=activePreviewSession();
  if(preview)return current?.profileId===preview.profileId&&current.capability===preview.capability&&
    current.paymentSessionId===preview.paymentSessionId?actor:null;
  return !current&&getStorySessionId()===sessionId?actor:null;
 });
}
function rememberPreviewGift(input:GiftTaxPaymentInput,method:GiftTaxSimulationMethod,phase:'bank'|'sync'|'complete'|'failed'){
 const preview=activePreviewSession();if(!preview)throw Error('GIFT_PROFILE_SCOPE_REQUIRED');
 const old=readPendingGiftTax();
 if(old&&(old.input.idempotencyKey!==input.idempotencyKey||canonical(old.input)!==canonical(input)||
   old.method!==method&&old.phase!=='failed'))throw Error('GIFT_PREVIOUS_SIMULATION_PENDING');
 giftTaxStoryInput(input,method,preview.paymentSessionId,preview.profileId);
 sessionStorage.setItem(GIFT_PENDING_SESSION_KEY,JSON.stringify({profileId:preview.profileId,
  sessionId:preview.paymentSessionId,input,method,phase}));
}
/** Only the active fictional account may recover an exact, unacknowledged
 * simulation. Never store or replay an authenticated real taxpayer payment. */
export function parsePendingGiftTax(raw:string|null,preview:{profileId:PreviewSession['profileId']|null;paymentSessionId:string}|null):PendingGiftTax|null{
 if(!raw||!preview)return null;
 try{
  const pending=JSON.parse(raw) as PendingGiftTax;
  if(pending.profileId!==preview.profileId||pending.sessionId!==preview.paymentSessionId||
    !methods.has(pending.method)||!pending.input||
    (pending.phase!==undefined&&!['bank','sync','complete','failed'].includes(pending.phase))||
    (preview.profileId===null&&(!['bank','sync','complete','failed'].includes(pending.phase??'')||
      (pending.phase==='bank'&&pending.method!=='BANK_BRANCH')))||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pending.input.idempotencyKey))
    return null;
  giftTaxStoryInput(pending.input,pending.method,pending.sessionId,pending.profileId);
  return pending;
 }catch{return null;}
}
export function readPendingGiftTax():PendingGiftTax|null{
 try{return parsePendingGiftTax(sessionStorage.getItem(GIFT_PENDING_SESSION_KEY),activePreviewSession());}catch{return null;}
}
export function readGuestGiftTax():PendingGiftTax|null{
 if((!giftGuestPersistenceEnabled&&!giftTaxDisconnectedDemoEnabled())||activePreviewSession())return null;
 try{return parsePendingGiftTax(sessionStorage.getItem(GUEST_GIFT_SESSION_KEY),{profileId:null,paymentSessionId:getStorySessionId()});}catch{return null;}
}
function rememberGuestGift(input:GiftTaxPaymentInput,method:GiftTaxSimulationMethod,phase:'bank'|'sync'|'complete'|'failed'):void{
 if(activePreviewSession())throw Error('GIFT_GUEST_SCOPE_CHANGED');
 const sessionId=getStorySessionId(),old=readGuestGiftTax();
 if(old&&(old.input.idempotencyKey!==input.idempotencyKey||canonical(old.input)!==canonical(input)||
   old.method!==method&&old.phase!=='failed'))
   throw Error('GIFT_PREVIOUS_SIMULATION_PENDING');
 giftTaxStoryInput(input,method,sessionId,null);
 sessionStorage.setItem(GUEST_GIFT_SESSION_KEY,JSON.stringify({profileId:null,sessionId,input,method,phase}));
}
export function prepareGuestGiftBankSlip(input:GiftTaxPaymentInput):void{
 rememberGuestGift(input,'BANK_BRANCH','bank');
}
/** Persist the full review only as same-session recovery context. The shared
 * adapter owns durable disconnected transactions and idempotency. */
export function prepareGiftTaxBankSlip(input:GiftTaxPaymentInput,guest=false):void{
 const preview=activePreviewSession();
 if(giftTaxDisconnectedDemoEnabled()){
  if(guest?Boolean(preview):!preview)throw Error(guest?'GIFT_GUEST_SCOPE_CHANGED':'GIFT_PROFILE_SCOPE_REQUIRED');
  const sessionId=getStorySessionId(),repository=openGiftTaxDisconnectedRepository(preview,sessionId);
  recordGiftTaxDisconnectedAttempt(repository,input,'BANK_BRANCH','INITIATED',sessionId,preview?.profileId??null);
 }
 if(guest)rememberGuestGift(input,'BANK_BRANCH','bank');
 else rememberPreviewGift(input,'BANK_BRANCH','bank');
}
/** Dismiss completed or unsubmitted sample state. A disconnected bank slip is
 * marked CANCELLED before its recovery context is cleared. */
export function dismissGiftTaxPending(guest=false):void{
 const preview=activePreviewSession();
 if((guest&&preview)||(!guest&&!preview))return;
 const old=guest?readGuestGiftTax():readPendingGiftTax();
 if(!old||old.phase==='sync')return;
 if(giftTaxDisconnectedDemoEnabled()&&old.phase==='bank'){
  const repository=openGiftTaxDisconnectedRepository(preview,old.sessionId);
  recordGiftTaxDisconnectedAttempt(repository,old.input,'BANK_BRANCH','CANCELLED',old.sessionId,preview?.profileId??null);
 }
 try{sessionStorage.removeItem(guest?GUEST_GIFT_SESSION_KEY:GIFT_PENDING_SESSION_KEY);}catch{/* private browsing can prevent storage removal */}
}
export function dismissGuestGiftResult():void{
 dismissGiftTaxPending(true);
}
function canonical(value:unknown):string{
 if(value===null||typeof value!=='object')return JSON.stringify(value)??'null';
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 const o=value as Record<string,unknown>;
 return '{'+Object.keys(o).sort().map(k=>JSON.stringify(k)+':'+canonical(o[k])).join(',')+'}';
}
function localSuccess(input:GiftTaxPaymentInput,method:GiftTaxSimulationMethod,sessionId:string,
 profileId:string|null,transaction:DemoLocalTransaction):GiftTaxPaymentOutcome{
 const story=giftTaxStoryInput(input,method,sessionId,profileId);
 const snapshot=story.details.receiptSnapshot as ChallanReceipt;
 const receipt:ChallanReceipt={...snapshot,id:transaction.id,challanNo:transaction.reference,
  gatewayTransactionId:transaction.reference,paymentMethod:method,createdAt:transaction.createdAt,isSimulatedDemo:true};
 return {kind:'SIMULATED_SUCCESS',reference:transaction.reference,method,createdAt:transaction.createdAt,receipt};
}
function persistDisconnectedStatus(input:GiftTaxPaymentInput,method:GiftTaxSimulationMethod,target:DemoLifecycle,
 guest:boolean):{sessionId:string;profile:PreviewSession|null;transaction:DemoLocalTransaction}{
 const sessionId=getStorySessionId(),profile=activePreviewSession();
 if(guest?Boolean(profile):!profile)throw Error(guest?'GIFT_GUEST_SCOPE_CHANGED':'GIFT_PROFILE_SCOPE_REQUIRED');
 const repository=openGiftTaxDisconnectedRepository(profile,sessionId);
 const transaction=recordGiftTaxDisconnectedAttempt(repository,input,method,target,sessionId,profile?.profileId??null);
 return {sessionId,profile,transaction};
}
/** Store a local failure in the shared adapter so retry/reload retains the same
 * immutable intent. The adapter permits FAILED -> INITIATED -> COMPLETED replay. */
export async function persistGiftTaxSimulationFailure(input:GiftTaxPaymentInput,method:GiftTaxSimulationMethod,
 failure:Extract<GiftTaxPaymentOutcome,{kind:'SIMULATED_FAILED'}>,guest=false):Promise<GiftTaxPaymentOutcome>{
 if(!giftTaxDisconnectedDemoEnabled())return failure;
 const {sessionId,profile,transaction}=persistDisconnectedStatus(input,method,'FAILED',guest);
 if(guest)rememberGuestGift(input,method,'failed');
 else rememberPreviewGift(input,method,'failed');
 if(transaction.status==='COMPLETED')return localSuccess(input,transaction.method as GiftTaxSimulationMethod,
  sessionId,profile?.profileId??null,transaction);
 return failure;
}
export async function persistGiftTaxSimulation(input:GiftTaxPaymentInput,method:GiftTaxSimulationMethod,guest=false):Promise<GiftTaxPaymentOutcome>{
 const sessionId=getStorySessionId(),preview=activePreviewSession();
 if(giftTaxDisconnectedDemoEnabled()){
  if(guest?Boolean(preview):!preview)throw Error(guest?'GIFT_GUEST_SCOPE_CHANGED':'GIFT_PROFILE_SCOPE_REQUIRED');
  const repository=openGiftTaxDisconnectedRepository(preview,sessionId);
  if(guest)rememberGuestGift(input,method,'sync');
  else rememberPreviewGift(input,method,'sync');
  const transaction=recordGiftTaxDisconnectedAttempt(repository,input,method,'COMPLETED',sessionId,preview?.profileId??null);
  if(transaction.status!=='COMPLETED')throw Error('GIFT_SAMPLE_PAYMENT_NOT_COMPLETED');
  if(guest)rememberGuestGift(input,method,'complete');
  else if(readPendingGiftTax()?.input.idempotencyKey===input.idempotencyKey){
   try{sessionStorage.removeItem(GIFT_PENDING_SESSION_KEY);}catch{/* the same idempotency key remains safe */}
  }
  return localSuccess(input,method,sessionId,preview?.profileId??null,transaction);
 }
 if(guest){
  if(preview||!giftGuestPersistenceEnabled)throw Error('GIFT_GUEST_SCOPE_CHANGED');
  const {supabase}=await import('./supabaseClient');
  if(supabase){const {data,error}=await supabase.auth.getSession();if(error||data.session)throw Error('GIFT_GUEST_SCOPE_CHANGED');}
  if(activePreviewSession()||getStorySessionId()!==sessionId)throw Error('GIFT_GUEST_SCOPE_CHANGED');
  rememberGuestGift(input,method,'sync');
 }else if(!preview)throw Error('GIFT_PROFILE_SCOPE_REQUIRED');
 const story=giftTaxStoryInput(input,method,sessionId,preview?.profileId??null);
 const pending={kind:'SIMULATED_SYNC_PENDING' as const,reference:String(story.details.receiptReference),method};
 if(preview){
  // Retain the original review in this tab BEFORE sending the first request.
  // A different review cannot overwrite an unresolved simulation.
  const old=readPendingGiftTax();
  if(old&&(old.input.idempotencyKey!==input.idempotencyKey||old.method!==method||canonical(old.input)!==canonical(input)))
   throw Error('GIFT_PREVIOUS_SIMULATION_PENDING');
  sessionStorage.setItem(GIFT_PENDING_SESSION_KEY,JSON.stringify({profileId:preview.profileId,sessionId,input,method}));
 }
 try{
  const ack=await persistSimulatedPayment(story,{claimAccount:!guest});
  if(!ack.mirrored||ack.officeSyncStatus!=='SYNCED')return pending;
  const receipt=await getConfirmedReceipt(ack.id);
  if(getStorySessionId()!==sessionId||activePreviewSession()?.capability!==preview?.capability||
    receipt.paymentTransactionId!==ack.id||receipt.paymentCategory!=='GIFT_TAX'||
    receipt.challanNo!==story.details.receiptReference||receipt.paymentMethod!==method||
    Math.round(receipt.totalAmount*100)!==story.amountMinor||
    receipt.paymentRemarks!==input.remarks||canonical(receipt.giftDetails)!==canonical(story.details.giftDetails))
    return pending;
  if(guest)rememberGuestGift(input,method,'complete');
  if(preview&&readPendingGiftTax()?.input.idempotencyKey===input.idempotencyKey){
   try{sessionStorage.removeItem(GIFT_PENDING_SESSION_KEY);}catch{/* the same idempotency key remains safe */}
  }
  return {kind:'SIMULATED_SUCCESS',reference:receipt.challanNo,method,createdAt:receipt.createdAt,receipt};
 }catch{return pending;}
}
