import {readDisconnectedRecipientNotices,listDisconnectedRecipientCases,submitDisconnectedRecipientCase,disconnectedRecipientMode} from '../../services/disconnectedRecipientNotices';
import {useEffect,useState,useRef} from 'react';
import {X} from 'lucide-react';
import {TaxPayModal} from '../ui/TaxPayModal';
import {UiSelect,UiTextarea} from '../ui/Controls';
import {PaymentStatusBadge} from '../ui/PaymentStatusBadge';
import {ReceivedPaymentNoticeDetails} from './ReceivedPaymentNoticeDetails';
import {DEMO_USERS,type DemoUserId} from '../../data/demoUsers';
import {canReportReceivedPayment,resolveCaseLifecycleStatus} from '../../services/paymentStatusLifecycle';
import {listReceivedPaymentNotices,type StoredReceivedPaymentNotice} from '../../services/demoReceivedPaymentNotices';
import {clearReceivedPaymentCaseIntent,type ReceivedPaymentCaseIntent} from '../../services/receivedPaymentCaseIntent';
import {submitPreviewReceivedPaymentReport,listPreviewCorrections,type PreviewCorrectionRecord} from '../../services/previewCorrections';
import {REPORT_REASONS,REPORT_DETAILS_MAX,buildReportReason} from '../../services/receivedPaymentReportReason';
export function PreviewReceivedPaymentReport({profileId,intent,language,onExit}:{profileId:string;intent:ReceivedPaymentCaseIntent;language:'en'|'bn';onExit:()=>void}){
 const bn=language==='bn';const tr=(en:string,b:string)=>bn?b:en;
 const local=disconnectedRecipientMode()&&intent.source==='local-demo';
 const readNotices=()=>local?Promise.resolve().then(()=>readDisconnectedRecipientNotices(profileId)):listReceivedPaymentNotices(profileId);
 const readCases=()=>local?Promise.resolve().then(()=>listDisconnectedRecipientCases(profileId)):listPreviewCorrections();
 const [notice,setNotice]=useState<StoredReceivedPaymentNotice|null>(null);
 const [phase,setPhase]=useState<'loading'|'ready'|'error'>('loading');
 const [selection,setSelection]=useState('');const [additionalDetails,setAdditionalDetails]=useState('');
 const [attemptedReason,setAttemptedReason]=useState<string|null>(null);const [busy,setBusy]=useState(false);
 const [error,setError]=useState(false);const [record,setRecord]=useState<PreviewCorrectionRecord|null>(null);
 const [statusStale,setStatusStale]=useState(false);
 const [attempt,setAttempt]=useState(0);const key=useRef(crypto.randomUUID());const submitLock=useRef(false);
 useEffect(()=>{let active=true;setPhase('loading');setStatusStale(false);void Promise.all([readNotices(),readCases()]).then(([rows,reports])=>{
  const row=rows.find(r=>r.eventId===intent.eventId&&r.allocationId===intent.targetAllocationId&&(!local||r.receiptReference===intent.originalReference));
  if(!row)throw Error('Recipient record unavailable');
  if(active){
    const existing=reports.find(r=>r.caseKind==='UNSOLICITED_PAYMENT_REPORT'&&r.recipientEventId===row.eventId&&r.paymentId===row.paymentId&&r.allocationId===row.allocationId);
    setNotice(row);setRecord(existing??null);setPhase('ready');
  }
 }).catch(()=>{if(active)setPhase('error');});return()=>{active=false;};},[profileId,intent.eventId,intent.targetAllocationId,attempt]);
 useEffect(()=>{
  if(!record||phase!=='ready')return;
  let active=true;let reading=false;
  const poll=async()=>{
   if(reading||submitLock.current)return;
   reading=true;
   try{
    const [payments,rows]=await Promise.all([readNotices(),readCases()]);
    const payment=payments.find(r=>r.eventId===intent.eventId&&r.allocationId===intent.targetAllocationId&&(!local||r.receiptReference===intent.originalReference));
    const current=rows.find(r=>r.id===record.id&&r.recipientEventId===intent.eventId&&r.paymentId===payment?.paymentId&&r.allocationId===payment?.allocationId);
    if(active&&!submitLock.current){
     if(payment&&current){setNotice(payment);setRecord(current);setStatusStale(false);}
     else setStatusStale(true);
    }
   }catch{if(active&&!submitLock.current)setStatusStale(true);}
   finally{reading=false;}
  };
  const refresh=()=>void poll();
  const timer=window.setInterval(refresh,5000);
  window.addEventListener('focus',refresh);
  return()=>{active=false;window.clearInterval(timer);window.removeEventListener('focus',refresh);};
 },[record?.id,phase,profileId,intent.eventId,intent.targetAllocationId]);
 const demoProfile=Object.prototype.hasOwnProperty.call(DEMO_USERS,profileId)?DEMO_USERS[profileId as DemoUserId]:null;
 const reportEligibility=notice?canReportReceivedPayment({
  actorId:profileId,
  actorTin:demoProfile?.tin??null,
  actorName:demoProfile?.nameEn??null,
  payerName:notice.payerName,
  recipientTin:notice.recipientTin,
  isRecipientNotice:true,
 }):{eligible:false,reason:'missing_recipient_notice' as const};
 const close=()=>{if(!busy){clearReceivedPaymentCaseIntent();onExit();}};
 const detailsMax=local?Math.max(0,450-selection.length-1):REPORT_DETAILS_MAX;
 const reason=record?.reason??attemptedReason??buildReportReason(selection,additionalDetails);
 const validReason=Boolean(reason&&reason.trim().length>=10&&Array.from(reason).length<=(local?450:1000));
 const submit=async()=>{if(!notice||!reportEligibility.eligible||submitLock.current||!reason||!validReason)return;submitLock.current=true;setAttemptedReason(reason);setBusy(true);setError(false);
 try{const saved=local?submitDisconnectedRecipientCase(profileId,intent,'RECIPIENT-REPORT',reason):await submitPreviewReceivedPaymentReport({caseKind:'UNSOLICITED_PAYMENT_REPORT',eventId:notice.eventId,requestKey:key.current,reason});
 if(saved.paymentId!==notice.paymentId||saved.allocationId!==notice.allocationId)throw Error('Report target mismatch');setRecord(saved);setStatusStale(false);}catch{setError(true);}finally{submitLock.current=false;setBusy(false);}};
 const cancelLabel=record?tr('Close','বন্ধ করুন'):tr('Cancel','বাতিল করুন');
 return <TaxPayModal title={tr('Report unknown or unauthorized payment','অপরিচিত বা অননুমোদিত পেমেন্ট রিপোর্ট করুন')} ariaLabel={tr('Report payment','পেমেন্ট রিপোর্ট করুন')} onClose={close} footer={<div className="receipt-view__actions receipt-view__actions--unified"><button type="button" aria-label={cancelLabel} title={cancelLabel} className="receipt-view__action receipt-view__action--secondary receipt-view__action--icon-mobile" disabled={busy} onClick={close}><X size={18} aria-hidden="true"/><span className="receipt-view__action-label">{cancelLabel}</span></button>{phase==='ready'&&reportEligibility.eligible&&(!local||!record)&&record?.officeSyncState!=='ACKNOWLEDGED'&&<button type="button" className="receipt-view__action receipt-view__action--primary" disabled={busy||!validReason} onClick={()=>void submit()}>{busy?tr('Submitting…','জমা হচ্ছে…'):record?tr('Retry Office delivery','অফিসে আবার পাঠান'):tr('Submit report','রিপোর্ট জমা দিন')}</button>}</div>}>
 {phase==='loading'&&<p role="status">{tr('Loading payment details…','পেমেন্টের তথ্য লোড হচ্ছে…')}</p>}
 {phase==='error'&&<div role="alert" className="space-y-3 text-sm"><p>{tr('Payment details unavailable.','পেমেন্টের তথ্য পাওয়া যায়নি।')}</p><button type="button" className="receipt-view__action receipt-view__action--secondary min-h-11 rounded-lg border border-taxpay-border bg-white px-3 py-1.5 text-sm font-semibold text-taxpay-primary" onClick={()=>setAttempt(a=>a+1)}>{tr('Retry','আবার চেষ্টা করুন')}</button></div>}
 {phase==='ready'&&notice&&!reportEligibility.eligible&&<div role="alert" className="rounded-xl border border-taxpay-border bg-[#fff7ed] p-4 text-sm text-[#9a3412]" data-testid="self-initiated-report-blocked">{tr('Self-initiated payments cannot be reported through the recipient-reporting workflow. Use correction requests if a payment detail needs to be amended.','নিজের শুরু করা পেমেন্ট প্রাপকের রিপোর্টিং প্রক্রিয়ায় রিপোর্ট করা যাবে না। পেমেন্টের কোনো তথ্য সংশোধনের প্রয়োজন হলে সংশোধনের আবেদন করুন।')}</div>}
 {phase==='ready'&&notice&&reportEligibility.eligible&&<div className="space-y-4"><p className="text-sm">{tr('Please provide the details below to report this payment.','এই পেমেন্টটি রিপোর্ট করতে নিচের তথ্য দিন।')}</p>
 <ReceivedPaymentNoticeDetails notice={notice} language={language} variant="report" showPaymentStatus={!record}/>
 {record?<label className="block text-sm font-semibold">{tr('Submitted reason and details','জমা দেওয়া কারণ ও বিবরণ')}<UiTextarea className="mt-2" rows={4} value={record.reason} disabled readOnly/></label>:<>
 <label className="block text-sm font-semibold">{tr('Reason for reporting','রিপোর্টের কারণ')} <span aria-hidden="true">*</span>
 <UiSelect required className="mt-2" value={selection} disabled={busy||attemptedReason!==null} onChange={e=>setSelection(e.target.value)}>
 <option value="">{tr('Select a reason','একটি কারণ নির্বাচন করুন')}</option>
 {REPORT_REASONS.map(option=><option key={option.value} value={option.value}>{bn?option.bn:option.value}</option>)}
 </UiSelect></label>
 <label className="block text-sm font-semibold">{tr('Additional details (optional)','অতিরিক্ত বিবরণ (ঐচ্ছিক)')}
 <UiTextarea className="mt-2" rows={4} maxLength={detailsMax} placeholder={tr('Provide any relevant information','প্রাসঙ্গিক তথ্য দিন')} value={additionalDetails} disabled={busy||attemptedReason!==null} onChange={e=>setAdditionalDetails(e.target.value)}/>
 <span className="block text-right text-sm text-taxpay-muted">{additionalDetails.length}/{detailsMax}</span></label>
 </>}{record&&<div role="status" data-testid="recipient-report-confirmation" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-taxpay-border bg-[#f8fafc] px-4 py-3 text-sm"><p className="break-all">{tr('Report reference','রিপোর্ট রেফারেন্স')}: <span className="font-mono">{record.id}</span></p><PaymentStatusBadge status={resolveCaseLifecycleStatus(record)} language={language} testId="recipient-report-current-status"/><p className="w-full text-taxpay-muted">{local||record.localOnly?tr('Saved in this browser only; not sent to Office.','শুধু এই ব্রাউজারে সংরক্ষিত; অফিসে পাঠানো হয়নি।'):record.officeSyncState==='ACKNOWLEDGED'?tr('Office delivery confirmed.','অফিসে পৌঁছানো নিশ্চিত হয়েছে।'):tr('Office delivery is not confirmed. You can retry.','অফিসে পৌঁছানো নিশ্চিত হয়নি। আবার চেষ্টা করতে পারেন।')}</p></div>}{record&&statusStale&&<p role="status" className="text-sm">{tr('Unable to refresh status. Showing last confirmed details; retrying automatically.','অবস্থা হালনাগাদ করা যায়নি। সর্বশেষ নিশ্চিত তথ্য দেখানো হচ্ছে; স্বয়ংক্রিয়ভাবে আবার চেষ্টা করা হবে।')}</p>}{error&&<p role="alert">{tr('Report could not be confirmed. Retry without creating another report.','রিপোর্ট নিশ্চিত করা যায়নি। আবার চেষ্টা করুন।')}</p>}</div>}
 </TaxPayModal>;
}
