import type {PreviewCorrectionRecord} from './previewCorrections';
import type {ReceivedPaymentCaseIntent} from './receivedPaymentCaseIntent';
import {getDemoUser} from '../data/demoUsers';
import {V11_PAYMENT_OPTIONS} from '../data/v11PaymentOptions';
import {openDisconnectedDemoRepository,type DemoLocalCase,type DemoLocalNotice} from './disconnectedDemoRepository';
import {PREVIEW_USER_KEY} from './previewAccountSession';
import type {PopupNoticeRow} from './receivedPaymentNotificationCards';
import type {ChallanReceipt} from '../types/tax';
import {groupReceivedPaymentNotificationCards} from './receivedPaymentNotificationCards';
import {buildReceivedPaymentSampleCertificate} from './receivedPaymentSampleCertificate';

export const disconnectedRecipientMode=()=>import.meta.env?.VITE_SUPABASE_DISABLED==='true';

export export type RecipientCorrectionDetails=Readonly<{proposedAY:string;proposedCircle:string;proposedHeadCode:string}>;
type RecipientCorrectionEnvelope={version:1;requestKey:string;reason:string;details:RecipientCorrectionDetails};
const LOCAL_CORRECTION_NOTE_PREFIX='SOHOJKOR-RECIPIENT-CORRECTION-V1:';

function validCorrectionDetails(value:unknown):value is RecipientCorrectionDetails{
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const row=value as Record<string,unknown>;
  return typeof row.proposedAY==='string'&&row.proposedAY.length<=30&&
    typeof row.proposedCircle==='string'&&row.proposedCircle.length<=160&&
    typeof row.proposedHeadCode==='string'&&row.proposedHeadCode.length<=80;
}
function validRequestKey(value:unknown):value is string{
  return typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,159}$/.test(value);
}

/** Stable key is scoped to the active fictional recipient, exact allocation and case kind. */
export function disconnectedRecipientCaseRequestKey(owner:string,intent:ReceivedPaymentCaseIntent):string{
  const source=owner+'\u0000'+intent.eventId+'\u0000'+intent.caseKind;
  const mask=(1n<<64n)-1n,prime=1099511628211n;
  let hash=14695981039346656037n;
  for(const character of source)hash=((hash^BigInt(character.codePointAt(0)!))*prime)&mask;
  return 'recipient-'+hash.toString(16).padStart(16,'0');
}

/** Legacy repository builds persist correction form fields inside the existing note field. */
export function encodeDisconnectedRecipientCorrectionNote(
  requestKey:string,reason:string,details:RecipientCorrectionDetails
):string{
  if(!validRequestKey(requestKey)||!validCorrectionDetails(details)||
     typeof reason!=='string'||Array.from(reason).length>1000)
    throw Error('Invalid local correction details');
  const envelope:RecipientCorrectionEnvelope={version:1,requestKey,reason,details};
  const encoded=LOCAL_CORRECTION_NOTE_PREFIX+JSON.stringify(envelope);
  if(Array.from(encoded).length>450)throw Error('Local correction details exceed the repository limit');
  return encoded;
}

/** Returns null for ordinary legacy notes; malformed versioned notes fail closed. */
export function decodeDisconnectedRecipientCorrectionNote(note:string):RecipientCorrectionEnvelope|null{
  if(!note.startsWith(LOCAL_CORRECTION_NOTE_PREFIX))return null;
  let value:unknown;
  try{value=JSON.parse(note.slice(LOCAL_CORRECTION_NOTE_PREFIX.length));}
  catch{throw Error('Invalid stored local correction details');}
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid stored local correction details');
  const row=value as Record<string,unknown>;
  if(row.version!==1||!validRequestKey(row.requestKey)||typeof row.reason!=='string'||
     Array.from(row.reason).length>1000||!validCorrectionDetails(row.details))
    throw Error('Invalid stored local correction details');
  return {version:1,requestKey:row.requestKey,reason:row.reason,details:row.details};
}

/** Browser-local account scope uses the same explicit login key as taxState.
 * It grants no hosted identity. Never derive ownership from a supplied TIN. */
function repository(owner:string){
  if(!disconnectedRecipientMode())throw Error('Disconnected mode required');
  return openDisconnectedDemoRepository(()=>{
    const current=getDemoUser(window.sessionStorage.getItem(PREVIEW_USER_KEY));
    return current?.id===owner?{kind:'account',id:current.id}:null;
  });
}

/** Only repository-projected allocations, never the payer's full amount.
 * Persisted timestamps are optional for compatibility with legacy repository records. */
export function projectDisconnectedRecipientNotice(owner:string,notice:DemoLocalNotice):PopupNoticeRow{
  const recipient=getDemoUser(owner),{transaction:tx,allocation:line}=notice;
  const state=notice as DemoLocalNotice & {acknowledgedAt?:string|null;dismissedAt?:string|null};
  if(!recipient||line.recipient!==recipient.id||tx.status!=='COMPLETED'||tx.simulationOnly!==true||
     !tx.completedAt||!tx.allocations.some(a=>a.id===line.id&&a.recipient===recipient.id)||
     tx.allocations.some(a=>a.recipient!==recipient.id)||notice.eventId!==tx.id+':'+line.id)
    throw Error('Invalid local recipient notice');
  const head=V11_PAYMENT_OPTIONS.find(h=>h.id===line.headId&&h.economicCode===line.economicCode);
  const serviceCode=tx.service==='INCOME_TAX'?head?.category??null:tx.service;
  return {eventId:notice.eventId,paymentId:tx.id,allocationId:line.id,
    recipientTin:recipient.tin,serviceCode,headId:line.headId===null?null:String(line.headId),
    assessmentYear:line.assessmentYear,amountMinor:line.amountMinor,receiptReference:tx.reference,
    createdAt:tx.completedAt,payerName:tx.payer.kind==='account'?getDemoUser(tx.payer.id)?.nameEn??null:null,
    paymentStatus:'SIMULATED_SUCCESS',isRead:notice.isRead,isDismissed:notice.isDismissed,
    acknowledgedAt:notice.isRead?state.acknowledgedAt??null:null,
    dismissedAt:notice.isDismissed?state.dismissedAt??null:null};
}
export function readDisconnectedRecipientNotices(owner:string):PopupNoticeRow[]{
  return repository(owner).notices().map(n=>projectDisconnectedRecipientNotice(owner,n));
}
export function setDisconnectedRecipientNoticeState(owner:string,eventId:string,patch:{isRead?:boolean;isDismissed?:boolean}):void{
  repository(owner).setNoticeState(eventId,patch);
}

export type DisconnectedRecipientCorrectionSelection=Readonly<{
  receipt:ChallanReceipt;eventId:string;allocationId:string;requestKey:string;
}>;

/** Build a correction-only receipt from the exact completed notice allocation. */
function exactRecipientReceipt(owner:string,notice:DemoLocalNotice):ChallanReceipt|null{
  const row=projectDisconnectedRecipientNotice(owner,notice);
  const [card]=groupReceivedPaymentNotificationCards([row]);
  const sample=card?buildReceivedPaymentSampleCertificate(owner,card):null;
  const allocations=sample?.receipt.allocationItems;
  if(!sample||!allocations||allocations.length!==1||allocations[0].allocationId!==notice.allocation.id)
    return null;
  return {...sample.receipt,taxZone:notice.allocation.zone??'',taxCircle:notice.allocation.circle??''};
}

/** Build a correction-only receipt from the exact completed notice allocation. */
export function buildDisconnectedRecipientCorrectionSelection(
  owner:string,intent:ReceivedPaymentCaseIntent,notice:DemoLocalNotice,
):DisconnectedRecipientCorrectionSelection|null{
  if(intent.source!=='local-demo'||intent.caseKind!=='CORRECTION_REVIEW'||!intent.targetAllocationId)
    throw Error('Exact local correction intent required');
  if(notice.eventId!==intent.eventId||notice.allocation.id!==intent.targetAllocationId||
     notice.transaction.reference!==intent.originalReference||notice.transaction.id+':'+notice.allocation.id!==intent.eventId)
    return null;
  const receipt=exactRecipientReceipt(owner,notice);
  if(!receipt)return null;
  return {
    receipt,eventId:intent.eventId,allocationId:intent.targetAllocationId,
    requestKey:disconnectedRecipientCaseRequestKey(owner,intent),
  };
}

/** Re-resolve the pending intent from the current account's completed notice rows. */
export function readDisconnectedRecipientCorrectionSelection(
  owner:string,intent:ReceivedPaymentCaseIntent,
):DisconnectedRecipientCorrectionSelection|null{
  const matches=repository(owner).notices().filter(n=>n.eventId===intent.eventId&&
    n.allocation.id===intent.targetAllocationId&&n.transaction.reference===intent.originalReference);
  if(matches.length!==1)return null;
  return buildDisconnectedRecipientCorrectionSelection(owner,intent,matches[0]);
}

type StoredRecipientCase=DemoLocalCase&{
  requestKey?:string;recipientEventId?:string|null;details?:Record<string,unknown>;
};

function storedCaseDetails(row:StoredRecipientCase):{
  reason:string;details:RecipientCorrectionDetails|null
}{
  const structured=row.details;
  if(structured&&typeof structured==='object'&&!Array.isArray(structured)){
    const value={
      proposedAY:typeof structured.proposedAY==='string'?structured.proposedAY:'',
      proposedCircle:typeof structured.proposedCircle==='string'?structured.proposedCircle:'',
      proposedHeadCode:typeof structured.proposedHeadCode==='string'?structured.proposedHeadCode:'',
    };
    return {reason:row.note,details:validCorrectionDetails(value)?value:null};
  }
  const legacy=decodeDisconnectedRecipientCorrectionNote(row.note);
  return legacy?{reason:legacy.reason,details:legacy.details}:{reason:row.note,details:null};
}

export function listDisconnectedRecipientCases(owner:string):PreviewCorrectionRecord[]{
  const repo=repository(owner),notices=repo.notices();
  return (repo.cases() as StoredRecipientCase[]).map(c=>{
    const n=notices.find(n=>n.transaction.id===c.transactionId&&n.allocation.id===c.allocationId);
    if(!n||n.transaction.reference!==c.reference||
       (c.recipientEventId!==undefined&&c.recipientEventId!==null&&c.recipientEventId!==n.eventId))
      throw Error('Local case target unavailable');
    const stored=storedCaseDetails(c);
    const details=stored.details;
    return {id:c.id,caseKind:c.kind,recipientEventId:n.eventId,paymentCompleted:true,
      paymentId:c.transactionId,originalReference:c.reference,allocationIndex:null,allocationId:c.allocationId,
      currentAY:n.allocation.assessmentYear,proposedAY:details?.proposedAY??'',
      currentCircle:n.allocation.circle??'',proposedCircle:details?.proposedCircle??'',
      currentHeadCode:n.allocation.economicCode??'',proposedHeadCode:details?.proposedHeadCode??'',
      reason:stored.reason,createdAt:c.createdAt,status:'RECORDED'};
  });
}

/** Build the same one-allocation sample receipt for an already saved local case. */
export function readDisconnectedRecipientCaseReceipt(
  owner:string,record:Pick<PreviewCorrectionRecord,'caseKind'|'recipientEventId'|'paymentId'|'allocationId'|'originalReference'>,
):ChallanReceipt|null{
  if(record.caseKind!=='CORRECTION_REVIEW'||!record.allocationId)return null;
  const matches=repository(owner).notices().filter(n=>n.eventId===record.recipientEventId&&
    n.transaction.id===record.paymentId&&n.allocation.id===record.allocationId&&
    n.transaction.reference===record.originalReference);
  if(matches.length!==1)return null;
  return exactRecipientReceipt(owner,matches[0]);
}

/** Build the same one-allocation sample receipt for an already saved local case. */
export function readDisconnectedRecipientCaseReceipt(
  owner:string,record:Pick<PreviewCorrectionRecord,'caseKind'|'recipientEventId'|'paymentId'|'allocationId'|'originalReference'>,
):ChallanReceipt|null{
  if(record.caseKind!=='CORRECTION_REVIEW'||!record.allocationId)return null;
  const matches=repository(owner).notices().filter(n=>n.eventId===record.recipientEventId&&
    n.transaction.id===record.paymentId&&n.allocation.id===record.allocationId&&
    n.transaction.reference===record.originalReference);
  if(matches.length!==1)return null;
  return exactRecipientReceipt(owner,matches[0]);
}

export function submitDisconnectedRecipientCase(
  owner:string,intent:ReceivedPaymentCaseIntent,reasonCode:string,note:string,
  correctionDetails?:RecipientCorrectionDetails,
):PreviewCorrectionRecord{
  if(intent.source!=='local-demo'||!intent.targetAllocationId)throw Error('Exact local recipient intent required');
  if(intent.caseKind==='CORRECTION_REVIEW'&&!correctionDetails||
     intent.caseKind==='UNSOLICITED_PAYMENT_REPORT'&&correctionDetails)
    throw Error('Invalid local case details');
  const repo=repository(owner);
  const n=repo.notices().find(n=>n.eventId===intent.eventId&&n.allocation.id===intent.targetAllocationId&&n.transaction.reference===intent.originalReference);
  if(!n||note.trim().length<10||Array.from(note).length>1000)throw Error('Invalid local case details');
  const requestKey=disconnectedRecipientCaseRequestKey(owner,intent);
  const structured=typeof (repo as unknown as {setCaseRead?:unknown}).setCaseRead==='function';
  const storedNote=correctionDetails&&!structured
    ?encodeDisconnectedRecipientCorrectionNote(requestKey,note.trim(),correctionDetails)
    :note.trim();
  if(Array.from(storedNote).length>(structured?1000:450))throw Error('Invalid local case details');
  const input={
    transactionId:n.transaction.id,allocationId:n.allocation.id,kind:intent.caseKind,
    reasonCode,note:storedNote,requestKey,recipientEventId:intent.eventId,
    ...(correctionDetails?{details:correctionDetails}:{}),
  };
  const c=repo.submitCase(input as Parameters<typeof repo.submitCase>[0]) as StoredRecipientCase;
  const saved=listDisconnectedRecipientCases(owner).find(r=>r.id===c.id&&r.recipientEventId===intent.eventId&&
    r.allocationId===intent.targetAllocationId&&r.originalReference===intent.originalReference);
  if(!saved||saved.reason!==note.trim()||
     correctionDetails&&(saved.proposedAY!==correctionDetails.proposedAY||
       saved.proposedCircle!==correctionDetails.proposedCircle||saved.proposedHeadCode!==correctionDetails.proposedHeadCode))
    throw Error('Local case not confirmed');
  window.dispatchEvent(new Event('taxpay:preview-corrections-changed'));
  return saved;
}
