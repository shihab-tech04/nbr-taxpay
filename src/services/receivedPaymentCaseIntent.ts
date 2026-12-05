import type {ReceivedPaymentNotice,StoredReceivedPaymentNotice} from './demoReceivedPaymentNotices';
import type {CorrectionCaseKind} from './correctionInquiryValidation';

/**
 * This is only a short-lived navigation draft for the existing Auth-owned
 * correction form. It grants no taxpayer identity, payment ownership or
 * reporting permission: SQL validates hosted requests, and the shared local
 * repository must recheck the current fictional actor and allocation for demo requests.
 * Never store the recipient's TIN, contact data, financial amount or preview
 * capability here.
 */
const STORAGE_KEY='sohojkor.received-payment-case-intent.v1';
const MAX_AGE_MS=30*60*1000;
const referencePattern=/^[A-Za-z0-9][A-Za-z0-9._/-]{5,79}$/;
const eventPattern=/^[0-9a-f-]{36}:(?:allocation|legacy):[1-9][0-9]*$/i;
const allocationPattern=/^\S(?:.{0,126}\S)?$/;
const localToken=/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,159}$/;
const uuidPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
type IntentSource='hosted'|'local-demo';
const intentSource=():IntentSource=>import.meta.env?.VITE_SUPABASE_DISABLED==='true'?'local-demo':'hosted';
const localTarget=(eventId:string,paymentId:string,allocationId:string|null):boolean=>
  uuidPattern.test(paymentId)&&allocationId!==null&&localToken.test(allocationId)&&
  eventId.length<=200&&eventId===paymentId+':'+allocationId;

export type ReceivedPaymentCaseIntent=Readonly<{
  eventId:string;
  originalReference:string;
  targetAllocationId:string|null;
  caseKind:CorrectionCaseKind;
  createdAt:number;
  source?:'local-demo';
}>;

type Notice=Pick<ReceivedPaymentNotice|StoredReceivedPaymentNotice,
  'eventId'|'paymentId'|'receiptReference'|'allocationId'>;

export function buildReceivedPaymentCaseIntent(
  notice:Notice,caseKind:CorrectionCaseKind,now=Date.now(),source:IntentSource='hosted'
):ReceivedPaymentCaseIntent {
  if(caseKind!=='CORRECTION_REVIEW'&&caseKind!=='UNSOLICITED_PAYMENT_REPORT')
    throw Error('Invalid inquiry type');
  if(source==='local-demo'){
    if(!localTarget(notice.eventId,notice.paymentId,notice.allocationId)||
       !notice.receiptReference||!localToken.test(notice.receiptReference)||
       !Number.isSafeInteger(now)||now<0)throw Error('Invalid local recipient payment reference');
    return {eventId:notice.eventId,originalReference:notice.receiptReference,
      targetAllocationId:notice.allocationId,caseKind,createdAt:now,source:'local-demo'};
  }
  if(!eventPattern.test(notice.eventId) || !referencePattern.test(notice.paymentId))
    throw Error('Invalid received payment reference');
  const reference=notice.receiptReference&&referencePattern.test(notice.receiptReference)
    ?notice.receiptReference:notice.paymentId;
  const allocation=notice.allocationId;
  if(allocation!==null&&(!allocationPattern.test(allocation)||allocation.length>128))
    throw Error('Invalid received payment allocation');
  if(!Number.isSafeInteger(now)||now<0)throw Error('Invalid intent timestamp');
  return {eventId:notice.eventId,originalReference:reference,
    targetAllocationId:allocation,caseKind,createdAt:now};
}
export function isValidReceivedPaymentCaseIntent(raw:unknown,now=Date.now(),source:IntentSource='hosted'):
  raw is ReceivedPaymentCaseIntent {
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return false;
  const item=raw as Record<string,unknown>;
  // Local repository event IDs use the immutable allocation ID, not a hosted
  // positional suffix. Never accept a local hint in the hosted authorization path.
  if(source==='local-demo')return Object.keys(item).length===6&&item.source==='local-demo'&&
    typeof item.eventId==='string'&&typeof item.targetAllocationId==='string'&&
    localTarget(item.eventId,item.eventId.slice(0,36),item.targetAllocationId)&&
    typeof item.originalReference==='string'&&localToken.test(item.originalReference)&&
    (item.caseKind==='CORRECTION_REVIEW'||item.caseKind==='UNSOLICITED_PAYMENT_REPORT')&&
    typeof item.createdAt==='number'&&Number.isSafeInteger(item.createdAt)&&
    Number.isSafeInteger(now)&&item.createdAt<=now&&now-item.createdAt<=MAX_AGE_MS;
  return Object.keys(item).length===5 &&
    typeof item.eventId==='string'&&eventPattern.test(item.eventId)&&
    typeof item.originalReference==='string'&&referencePattern.test(item.originalReference)&&
    (item.targetAllocationId===null||typeof item.targetAllocationId==='string'&&
      allocationPattern.test(item.targetAllocationId)&&item.targetAllocationId.length<=128)&&
    (item.caseKind==='CORRECTION_REVIEW'||item.caseKind==='UNSOLICITED_PAYMENT_REPORT')&&
    typeof item.createdAt==='number'&&Number.isSafeInteger(item.createdAt)&&
    Number.isSafeInteger(now)&&item.createdAt<=now&&now-item.createdAt<=MAX_AGE_MS;
}

export function shouldOpenReceivedPaymentCaseDirectly(caseKind:CorrectionCaseKind,authenticated:boolean,disconnectedDemo:boolean):boolean {
  return authenticated||disconnectedDemo||caseKind==='UNSOLICITED_PAYMENT_REPORT';
}

export function queueReceivedPaymentCaseIntent(notice:Notice,caseKind:CorrectionCaseKind):void {
  const draft=buildReceivedPaymentCaseIntent(notice,caseKind,Date.now(),intentSource());
  window.sessionStorage.setItem(STORAGE_KEY,JSON.stringify(draft));
}
export function readReceivedPaymentCaseIntent():ReceivedPaymentCaseIntent|null {
  try {
    const raw=window.sessionStorage.getItem(STORAGE_KEY);
    if(!raw)return null;
    const value:unknown=JSON.parse(raw);
    if(isValidReceivedPaymentCaseIntent(value,Date.now(),intentSource()))return value;
    window.sessionStorage.removeItem(STORAGE_KEY);
  }catch{/* Storage may be blocked, expired or malformed. Never authorize from it. */}
  return null;
}
export function clearReceivedPaymentCaseIntent():void {
  try{window.sessionStorage.removeItem(STORAGE_KEY);}
  catch{/* Leave the server-side owner check authoritative. */}
}

/** An exact source reference is required before this hint may bypass a payer
 * session claim. SQL still has to authenticate and authorize this allocation.
 */
export function receivedAllocationForReference(
  intent:ReceivedPaymentCaseIntent|null,reference:string
):string|null {
  if(!intent||intent.source==='local-demo'||!intent.targetAllocationId||
     intent.originalReference!==reference.trim())return null;
  return intent.targetAllocationId;
}
