import {useState} from 'react';
import {useTaxState} from '../../services/taxState';
import {useCorrectionNotices,markCorrectionNoticeRead,correctionNoticeTitle,listPreviewCorrections} from '../../services/previewCorrections';
import {UiButton} from '../ui/Controls';
import {TaxPayModal} from '../ui/TaxPayModal';
import {TaxPayTableState} from '../ui/TaxPayDataTable';
import {listReceivedPaymentNotices} from '../../services/demoReceivedPaymentNotices';
import {queueReceivedPaymentCaseIntent} from '../../services/receivedPaymentCaseIntent';
import {formatUiDateTime} from '../../utils/timeFormat';
export function PreviewCorrectionNotifications(){
 const {previewAccount,language,navigate}=useTaxState();
 const notices=useCorrectionNotices(previewAccount?.id??null,true);
 const [busy,setBusy]=useState<string|null>(null),[error,setError]=useState(false);
 const tr=(en:string,bn:string)=>language==='bn'?bn:en;
 const [selected,setSelected]=useState<{owner:string;eventId:string}|null>(null);
 const detail=selected?.owner===previewAccount?.id?notices.items.find(n=>n.eventId===selected?.eventId):undefined;
 if(!previewAccount)return null;
 const openNotice=async(requestId:string,reference:string,code:string)=>{
  if(!code.startsWith('REPORT_')){navigate('corrections',{correctionRequestId:requestId,originalReference:reference});return;}
  if(busy!==null)return;
  setBusy(requestId);setError(false);
  try{
    const [reports,payments]=await Promise.all([listPreviewCorrections(),listReceivedPaymentNotices(previewAccount.id)]);
    const report=reports.find(r=>r.id===requestId&&r.caseKind==='UNSOLICITED_PAYMENT_REPORT');
    const payment=payments.find(p=>p.eventId===report?.recipientEventId&&p.paymentId===report.paymentId&&p.allocationId===report.allocationId);
    if(!report||!payment)throw Error('Report unavailable');
    queueReceivedPaymentCaseIntent(payment,'UNSOLICITED_PAYMENT_REPORT');
    navigate('corrections',{reportReturn:'account_notifications'});
  }catch{setError(true);}finally{setBusy(null);}
 };
 return <section className="taxpayer-records-panel rounded-2xl border border-taxpay-border bg-white p-4 sm:p-5 space-y-3" aria-label={tr('Correction notifications','সংশোধনের বিজ্ঞপ্তি')} data-testid="correction-notifications">
 <div className="taxpay-table-toolbar"><h2 className="text-base font-semibold">{tr('Correction notifications','সংশোধনের বিজ্ঞপ্তি')}</h2><UiButton variant="outline" type="button" onClick={notices.retry}>{tr('Refresh','রিফ্রেশ')}</UiButton></div>
 {notices.phase==='loading'?<TaxPayTableState>{tr('Loading notifications…','বিজ্ঞপ্তি লোড হচ্ছে…')}</TaxPayTableState>:notices.phase==='error'?<TaxPayTableState tone="error">{tr('Correction notifications unavailable. Try again.','বিজ্ঞপ্তি পাওয়া যায়নি। আবার চেষ্টা করুন।')}</TaxPayTableState>:notices.items.length===0?<TaxPayTableState>{tr('No correction notifications yet.','এখনো সংশোধনের বিজ্ঞপ্তি নেই।')}</TaxPayTableState>:<ul className="divide-y divide-taxpay-border">
 {notices.items.map(n=>{
 const openRow=()=>{if(busy!==null)return;setSelected({owner:previewAccount.id,eventId:n.eventId});setError(false);};
 return <li key={n.eventId} role="button" tabIndex={busy!==null?-1:0} aria-disabled={busy!==null}
  onClick={openRow}
  onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openRow();}}}
  className="py-3 px-2 -mx-2 rounded-lg space-y-1 cursor-pointer transition-colors duration-200 ease-in-out hover:bg-taxpay-light/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-taxpay-primary">
 <div className="flex flex-wrap items-center justify-between gap-2"><p className={n.isRead?"text-sm font-semibold":"text-sm font-semibold"}>{correctionNoticeTitle(n.code,language)}</p></div>
 <p className="text-sm text-taxpay-muted truncate block max-w-full" title={`${n.reference} · ${formatUiDateTime(n.createdAt,language)}`}>{n.reference} · {formatUiDateTime(n.createdAt,language)}</p>
 {n.detail&&<p className="text-sm break-words">{n.detail}</p>}
 </li>;
 })}</ul>}
 {error&&<p role="alert">{tr('Could not complete the notification action. Please retry.','বিজ্ঞপ্তির কার্যক্রম সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।')}</p>}
 {detail&&<TaxPayModal title={correctionNoticeTitle(detail.code,language)} ariaLabel={tr('Notification details','বিজ্ঞপ্তির বিস্তারিত')} onClose={()=>{if(!busy)setSelected(null);}} footer={<div className="flex flex-wrap gap-2 justify-end w-full">
 <UiButton type="button" variant="outline" disabled={busy!==null} onClick={async()=>{setBusy(detail.eventId);setError(false);try{await markCorrectionNoticeRead(detail.eventId,!detail.isRead);notices.retry();}catch{setError(true);}finally{setBusy(null);}}}>{detail.isRead?tr('Mark as unread','অপঠিত হিসেবে চিহ্নিত করুন'):tr('Mark as read','পঠিত হিসেবে চিহ্নিত করুন')}</UiButton>
 <UiButton type="button" disabled={busy!==null} onClick={()=>void openNotice(detail.requestId,detail.reference,detail.code)}>{detail.code.startsWith('REPORT_')?tr('View report','রিপোর্ট দেখুন'):tr('View correction','সংশোধন দেখুন')}</UiButton>
 </div>}><div className="space-y-3"><p className="break-all text-sm">{detail.reference} · <time dateTime={detail.createdAt}>{formatUiDateTime(detail.createdAt,language)}</time></p>{detail.detail&&<p className="break-words">{detail.detail}</p>}{error&&<p role="alert">{tr('Could not complete the notification action. Please retry.','বিজ্ঞপ্তির কার্যক্রম সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।')}</p>}</div></TaxPayModal>}
 </section>;
}
