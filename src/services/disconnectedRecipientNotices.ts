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
 * The repository records booleans, not read timestamps; leave those unknown. */
export function projectDisconnectedRecipientNotice(owner:string,notice:DemoLocalNotice):PopupNoticeRow{
  const recipient=getDemoUser(owner),{transaction:tx,allocation:line}=notice;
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
    acknowledgedAt:null,dismissedAt:null};
}
export function readDisconnectedRecipientNotices(owner:string):PopupNoticeRow[]{
  return repository(owner).notices().map(n=>projectDisconnectedRecipientNotice(owner,n));
}
export function setDisconnectedRecipientNoticeState(owner:string,eventId:string,patch:{isRead?:boolean;isDismissed?:boolean}):void{
  repository(owner).setNoticeState(eventId,patch);
}
