import type {PreviewCorrectionRecord} from './previewCorrections';
import type {ReceivedPaymentCaseIntent} from './receivedPaymentCaseIntent';
import {getDemoUser} from '../data/demoUsers';
import {V11_PAYMENT_OPTIONS} from '../data/v11PaymentOptions';
import {openDisconnectedDemoRepository,type DemoLocalNotice} from './disconnectedDemoRepository';
import {PREVIEW_USER_KEY} from './previewAccountSession';
import type {PopupNoticeRow} from './receivedPaymentNotificationCards';

export const disconnectedRecipientMode=()=>import.meta.env?.VITE_SUPABASE_DISABLED==='true';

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

export function listDisconnectedRecipientCases(owner:string):PreviewCorrectionRecord[]{
  const repo=repository(owner),notices=repo.notices();
  return repo.cases().map(c=>{
    const n=notices.find(n=>n.transaction.id===c.transactionId&&n.allocation.id===c.allocationId);
    if(!n||n.transaction.reference!==c.reference)throw Error('Local case target unavailable');
    return {id:c.id,caseKind:c.kind,recipientEventId:n.eventId,paymentCompleted:true,
      paymentId:c.transactionId,originalReference:c.reference,allocationIndex:null,allocationId:c.allocationId,
      currentAY:n.allocation.assessmentYear,proposedAY:'',currentCircle:n.allocation.circle??'',proposedCircle:'',
      currentHeadCode:n.allocation.economicCode??'',proposedHeadCode:'',reason:c.note,createdAt:c.createdAt,status:'RECORDED'};
  });
}
export function submitDisconnectedRecipientCase(owner:string,intent:ReceivedPaymentCaseIntent,reasonCode:string,note:string):PreviewCorrectionRecord{
  if(intent.source!=='local-demo'||!intent.targetAllocationId)throw Error('Exact local recipient intent required');
  const repo=repository(owner);
  const n=repo.notices().find(n=>n.eventId===intent.eventId&&n.allocation.id===intent.targetAllocationId&&n.transaction.reference===intent.originalReference);
  if(!n||note.trim().length<10||Array.from(note).length>450)throw Error('Invalid local case details');
  const c=repo.submitCase({transactionId:n.transaction.id,allocationId:n.allocation.id,kind:intent.caseKind,reasonCode,note});
  const saved=listDisconnectedRecipientCases(owner).find(r=>r.id===c.id&&r.recipientEventId===intent.eventId);
  if(!saved)throw Error('Local case not confirmed');
  window.dispatchEvent(new Event('taxpay:preview-corrections-changed'));
  return saved;
}
