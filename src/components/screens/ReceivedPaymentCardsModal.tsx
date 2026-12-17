import {useLayoutEffect,useRef,useState,useEffect} from 'react';
import {Flag,FilePenLine,X} from 'lucide-react';
import {TaxPayModal} from '../ui/TaxPayModal';
import {UiButton} from '../ui/Controls';
import {ReceivedPaymentCardItem} from '../ui/ReceivedPaymentCardItem';
import {ReceiptView} from '../common/ReceiptView';
import {ReceivedPaymentNoticeDetails} from './ReceivedPaymentNoticeDetails';
import {recordedActivityCategoryLabel} from '../../services/activityRecordedCategory';
import {
  canReportReceivedPayment,
  formatReadableAssessmentYear,
} from '../../services/paymentStatusLifecycle';
import {canViewPaymentCertificate,isValidLocalSampleCertificateModel,type PaymentCertificateModel} from '../../services/paymentCertificateModel';
import type {ReceivedPaymentCard} from '../../services/receivedPaymentNotificationCards';
import type {ChallanReceipt} from '../../types/tax';
import type {StoredReceivedPaymentNotice} from '../../services/demoReceivedPaymentNotices';
import {assertRecipientCertificateScope} from '../../services/receivedPaymentCertificateScope';
import {assertReceivedPaymentSampleCertificateScope,type ReceivedPaymentSampleCertificate} from '../../services/receivedPaymentSampleCertificate';
import {receivedPaymentNoticePresentation} from '../../services/receivedPaymentNoticePresentation';
import {V11_PAYMENT_OPTIONS} from '../../data/v11PaymentOptions';
import {formatSourceHeadSection} from '../../data/v11SourceHeads';
import {formatUiDateTime} from '../../utils/timeFormat';

function formatCardAmountMinor(amountMinor:bigint,language:'en'|'bn'):string{
  const negative=amountMinor<0n;
  const abs=negative?-amountMinor:amountMinor;
  const whole=abs/100n;
  const paisa=String(abs%100n).padStart(2,'0');
  const locale=language==='bn'?'bn-BD':'en-IN';
  const wholeFormatted=new Intl.NumberFormat(locale).format(whole);
  const paisaFormatted=language==='bn'
    ?paisa.replace(/\d/g,digit=>'০১২৩৪৫৬৭৮৯'[Number(digit)]??digit)
    :paisa;
  return `${negative?'-':''}৳${wholeFormatted}.${paisaFormatted}`;
}

export interface ReceivedPaymentActorContext{
  id?:string|null;
  tin?:string|null;
  name?:string|null;
}

type Props={
  language:'en'|'bn';
  cards:readonly ReceivedPaymentCard[];
  certificateAudience:'auth'|'preview';
  currentActor?:ReceivedPaymentActorContext;
  onDismiss:(shown:readonly string[])=>void;
  busy?:boolean;
  allowEmpty?:boolean;
  externalError?:string;
  onRetryExternal?:()=>void;
  /** Authenticated results must be server-authorized. Preview samples are built
   * locally only from the current capability-scoped notice rows. */
  loadRecipientCertificate:(card:ReceivedPaymentCard)=>Promise<ChallanReceipt|ReceivedPaymentSampleCertificate|null>;
  onReport:(row:StoredReceivedPaymentNotice)=>void;
  onCorrection:(row:StoredReceivedPaymentNotice)=>void;
};

/** Shared list-to-certificate UI. Mount with an owner-specific key, using the
 * complete scoped feed and the existing authorized report/correction handlers.
 * No account/SQL access or notice acknowledgement is invented by this view. */
export function ReceivedPaymentCardsModal({language,cards,certificateAudience,currentActor,onDismiss,loadRecipientCertificate,onReport,onCorrection,busy=false,allowEmpty=false,externalError='',onRetryExternal}:Props){
  const bn=language==='bn';
  const tr=(en:string,translated:string)=>bn?translated:en;
  const [active,setActive]=useState<ReceivedPaymentCard|null>(null);
  const [receipt,setReceipt]=useState<ChallanReceipt|null>(null);
  const [certificateModel,setCertificateModel]=useState<PaymentCertificateModel|null>(null);
  const [loading,setLoading]=useState(false);
  const [unavailable,setUnavailable]=useState(false);
  const [error,setError]=useState('');
  const [caseTarget,setCaseTarget]=useState<{card:ReceivedPaymentCard;kind:'report'|'correction'}|null>(null);
  const [caseEventId,setCaseEventId]=useState('');
  const isReportEligible=(card:ReceivedPaymentCard)=>canReportReceivedPayment({
    actorId:currentActor?.id,
    actorTin:currentActor?.tin,
    actorName:currentActor?.name,
    payerName:card.payerName,
    recipientTin:card.rows[0]?.recipientTin,
    isRecipientNotice:true,
  }).eligible;
  const dispatchCase=(row:StoredReceivedPaymentNotice,kind:'report'|'correction')=>{
    if(busy)return;
    if(kind==='report'){
      const check=canReportReceivedPayment({
        actorId:currentActor?.id,
        actorTin:currentActor?.tin,
        actorName:currentActor?.name,
        payerName:row.payerName,
        recipientTin:row.recipientTin,
        isRecipientNotice:true,
      });
      if(!check.eligible)return;
      onReport(row);
    }else onCorrection(row);
  };
  const caseHead=(row:StoredReceivedPaymentNotice)=>{
    const head=row.headId&&/^\d+$/.test(row.headId)?V11_PAYMENT_OPTIONS.find(option=>String(option.id)===row.headId):undefined;
    return head&&(head.category===row.serviceCode||row.serviceCode==='OTHER_TAX_PAYMENT')
      ?formatSourceHeadSection(head.economicCode,'source-section')+' — '+(bn?head.nameBn:head.nameEn)
      :tr('Payment head unavailable','পেমেন্ট খাত পাওয়া যায়নি')+' · '+recordedActivityCategoryLabel(row.serviceCode,language);
  };
  const chooseCase=(card:ReceivedPaymentCard,kind:'report'|'correction')=>{
    if(kind==='report'&&!isReportEligible(card))return;
    if(!active){
      scroll.current=list.current?.closest<HTMLElement>('.taxpay-modal__body')?.scrollTop??scroll.current;
      triggerId.current=card.paymentId+':report';
    }
    if(card.rows.length===1){dispatchCase(card.rows[0],kind);return;}
    setCaseEventId('');setCaseTarget({card,kind});
  };
  const shownUnread=useRef<readonly string[]>([]);
  useLayoutEffect(()=>{
    if(!active&&!caseTarget)shownUnread.current=cards.flatMap(card=>card.unreadEventIds);
  },[cards,active,caseTarget]);
  const request=useRef(0);
  const list=useRef<HTMLDivElement>(null);
  const content=useRef<HTMLDivElement>(null);
  const scroll=useRef(0);
  const triggerId=useRef<string|null>(null);
  const triggers=useRef(new Map<string,HTMLButtonElement>());
  useEffect(()=>()=>{request.current++;},[]);
  useLayoutEffect(()=>{
    const body=(active?content.current:list.current)?.closest<HTMLElement>('.taxpay-modal__body');
    if(body)body.scrollTop=active?0:scroll.current;
    if(!active&&!caseTarget&&triggerId.current)triggers.current.get(triggerId.current)?.focus({preventScroll:true});
  },[active,caseTarget]);
  const back=()=>{
    request.current++;setActive(null);setReceipt(null);setCertificateModel(null);setLoading(false);setUnavailable(false);setError('');
  };
  const open=async(card:ReceivedPaymentCard)=>{
    if(busy)return;
    const revision=++request.current;
    scroll.current=list.current?.closest<HTMLElement>('.taxpay-modal__body')?.scrollTop??scroll.current;
    setActive(card);setReceipt(null);setCertificateModel(null);setLoading(true);setUnavailable(false);setError('');
    try{
      const loaded=await loadRecipientCertificate(card);
      if(loaded===null){if(revision===request.current)setUnavailable(true);return;}
      const sample='receipt' in loaded&&'model' in loaded;
      const next=sample?loaded.receipt:loaded;
      if(sample){
        assertReceivedPaymentSampleCertificateScope(loaded.profileId,card,loaded);
        if(!isValidLocalSampleCertificateModel(loaded.model))throw Error('Invalid sample certificate model');
      }else{
        // A receipt for a different parent or payer-wide total is never shown.
        // Authenticated resolvers still enforce recipient authorization server-side.
        assertRecipientCertificateScope(card,next,certificateAudience==='auth');
        if(!canViewPaymentCertificate(next))throw Error('Recipient certificate is not verified');
      }
      if(revision===request.current){setReceipt(next);setCertificateModel(sample?loaded.model:null);}
    }catch{
      if(revision===request.current)setError(tr('The certificate could not be verified. Please retry.','সনদ যাচাই করা যায়নি। আবার চেষ্টা করুন।'));
    }finally{if(revision===request.current)setLoading(false);}
  };
  if(!cards.length&&!active&&!allowEmpty)return null;
  const count=new Intl.NumberFormat(bn?'bn-BD':'en-BD').format(cards.length);
  const listSummary=cards.length===0
    ?tr('No received payments recorded for this account yet.','এই অ্যাকাউন্টে এখনো কোনো প্রাপ্ত পেমেন্ট নেই।')
    :cards.every(card=>card.completed)
    ?cards.length===1?tr('A payment has been made on your behalf.','আপনার পক্ষ থেকে একটি পেমেন্ট করা হয়েছে।')
      :tr(count+' payments have been made on your behalf.','আপনার পক্ষ থেকে '+count+'টি পেমেন্ট করা হয়েছে।')
    :cards.length===1&&cards[0].rows.every(row=>row.paymentStatus==='SIMULATED_INITIATED')?tr('A payment has been initiated on your behalf.','আপনার পক্ষ থেকে একটি পেমেন্ট শুরু হয়েছে।')
      :tr(count+(cards.length===1?' received payment record.':' received payment records.'),'প্রাপ্ত পেমেন্ট রেকর্ড '+count+'টি।');
  const category=(card:ReceivedPaymentCard)=>card.serviceCodes.map(service=>recordedActivityCategoryLabel(service,language)).join(', ');
  const activeCanReport=active?isReportEligible(active):false;
  return <TaxPayModal title={caseTarget?tr(caseTarget.kind==='report'?'Report payment':'Apply for correction',caseTarget.kind==='report'?'পেমেন্ট রিপোর্ট করুন':'সংশোধনের আবেদন'):active?category(active):tr('Received payments','প্রাপ্ত পেমেন্ট')} className={active&&receipt&&!caseTarget?'receipt-modal':'taxpayer-authorization-modal received-payment-cards-modal'}
    onClose={()=>{if(!busy){const shown=shownUnread.current;onDismiss(shown);setCaseTarget(null);back();}}} onBack={caseTarget?()=>setCaseTarget(null):active?back:undefined} backLabel={tr('Back','ফিরে যান')}
    closeIconLabel={tr('Close modal','বন্ধ করুন')} hideFooter={caseTarget?false:!active||(!receipt&&!unavailable)} footer={caseTarget?<div className="receipt-view__actions receipt-view__actions--unified"><UiButton variant="outline" aria-label={tr('Cancel','বাতিল করুন')} title={tr('Cancel','বাতিল করুন')} className="receipt-view__action receipt-view__action--secondary receipt-view__action--icon-mobile" onClick={()=>setCaseTarget(null)}><X size={18} aria-hidden="true"/><span className="receipt-view__action-label">{tr('Cancel','বাতিল করুন')}</span></UiButton><UiButton className="receipt-view__action receipt-view__action--primary" disabled={busy||!caseEventId} onClick={()=>{const row=caseTarget.card.rows.find(row=>row.eventId===caseEventId);if(row)dispatchCase(row,caseTarget.kind);}}>{tr('Continue','চালিয়ে যান')}</UiButton></div>:unavailable&&active?<div className="receipt-view__actions receipt-view__actions--unified">{activeCanReport&&<UiButton variant="outline" disabled={busy} aria-label={tr('Report payment','পেমেন্ট রিপোর্ট করুন')} title={tr('Report payment','পেমেন্ট রিপোর্ট করুন')} className="receipt-view__action receipt-view__action--secondary receipt-view__action--icon-mobile" onClick={()=>chooseCase(active,'report')}><Flag size={18} aria-hidden="true"/><span className="receipt-view__action-label">{tr('Report payment','পেমেন্ট রিপোর্ট করুন')}</span></UiButton>}<UiButton disabled={busy} className="receipt-view__action receipt-view__action--primary" onClick={()=>chooseCase(active,'correction')}><FilePenLine size={18} aria-hidden="true"/><span>{tr('Apply for correction','সংশোধনের আবেদন')}</span></UiButton></div>:<></>}>
    {externalError&&<div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-taxpay-error"><span>{externalError}</span>{onRetryExternal&&<UiButton variant="outline" className="receipt-view__action receipt-view__action--secondary" onClick={onRetryExternal}>{tr('Retry','আবার চেষ্টা করুন')}</UiButton>}</div>}
    {busy&&<p role="status">{tr('Confirming dismissal…','নিশ্চিত করা হচ্ছে…')}</p>}
     {caseTarget?<fieldset className="space-y-3" data-testid="received-payment-case-target"><legend className="mb-3 font-semibold">{tr('Select the payment item for this request','এই অনুরোধের জন্য পেমেন্ট আইটেম নির্বাচন করুন')}</legend>{caseTarget.card.rows.map(row=><label key={row.eventId} data-recipient-event-id={row.eventId} className="flex cursor-pointer items-start gap-3 rounded-lg border border-taxpay-border p-3"><input type="radio" name="received-payment-case-target" checked={caseEventId===row.eventId} onChange={()=>setCaseEventId(row.eventId)}/><span className="min-w-0 flex-1 space-y-1 text-sm"><span className="block font-semibold">{caseHead(row)}</span><span className="block">{formatReadableAssessmentYear(row.assessmentYear)} · {receivedPaymentNoticePresentation(row,language).amount}</span></span></label>)}</fieldset>:!active?<div ref={list} className="received-payment-cards-modal__list" data-testid="received-payment-card-list">
      <p className="text-[14px] text-[#475569]" data-testid="received-payment-card-summary">{listSummary}</p>
      {cards.length===0?(
        <div role="status" data-testid="received-payment-empty-state" className="rounded-[8px] border border-taxpay-border bg-[#fafbfd] p-6 text-center text-[14px] text-[#475569]">
          {tr('When someone pays tax on your behalf, the received payment will appear here.','আপনার পক্ষে কেউ কর পরিশোধ করলে প্রাপ্ত পেমেন্টটি এখানে দেখা যাবে।')}
        </div>
      ):(
        <div className="received-payment-cards-modal__stack">
          {cards.map(card=>{
            const eligible=isReportEligible(card);
            return <ReceivedPaymentCardItem
              key={card.paymentId}
              paymentId={card.paymentId}
              title={category(card)}
              amountLabel={formatCardAmountMinor(card.amountMinor,language)}
              facilitatedByLabel={card.payerName??tr('Not available','পাওয়া যায়নি')}
              assessmentYearLabel={card.assessmentYears.length>0?card.assessmentYears.map(formatReadableAssessmentYear).join(', '):tr('Not available','পাওয়া যায়নি')}
              dateTime={card.createdAt}
              dateTimeLabel={formatUiDateTime(card.createdAt,language,{timeZone:'Asia/Dhaka'})}
              language={language}
              canReport={eligible}
              busy={busy}
              onReport={eligible?()=>chooseCase(card,'report'):undefined}
              onViewCertificate={()=>{triggerId.current=card.paymentId;void open(card);}}
              reportButtonRef={element=>{if(element)triggers.current.set(card.paymentId+':report',element);else triggers.current.delete(card.paymentId+':report');}}
              viewButtonRef={element=>{if(element)triggers.current.set(card.paymentId,element);else triggers.current.delete(card.paymentId);}}
            />;
          })}
        </div>
      )}
    </div>:<div ref={content}>
      {loading&&<p role="status">{tr('Verifying certificate…','সনদ যাচাই করা হচ্ছে…')}</p>}
      {error&&<div role="alert" className="space-y-3"><p>{error}</p><UiButton variant="outline" className="receipt-view__action receipt-view__action--secondary" onClick={()=>void open(active)}>{tr('Retry','আবার চেষ্টা করুন')}</UiButton></div>}
      {unavailable&&<div className="space-y-3" data-testid="received-payment-certificate-unavailable"><p role="status">{tr('A certificate is not available for this recorded payment. Review the verified payment details below.','এই নথিভুক্ত পেমেন্টের সনদ পাওয়া যাচ্ছে না। যাচাইকৃত পেমেন্টের বিবরণ দেখুন।')}</p>{active.rows.map(row=><div key={row.eventId} data-recipient-event-id={row.eventId} className="rounded-lg border border-taxpay-border p-3"><ReceivedPaymentNoticeDetails notice={row} language={language}/></div>)}</div>}
      {receipt&&!caseTarget&&<ReceiptView receipt={receipt} embedded certificate accountRecordView
        certificateModelOverride={certificateModel??undefined}
        receivedNotificationActions={{...(activeCanReport?{onReport:()=>chooseCase(active,'report')}:{}),onCorrection:()=>chooseCase(active,'correction')}}/>}
    </div>}
  </TaxPayModal>;
}
