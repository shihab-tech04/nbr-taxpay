import {useLayoutEffect,useRef,useState,useEffect} from 'react';
import {TaxPayModal} from '../ui/TaxPayModal';
import {ReceiptView} from '../common/ReceiptView';
import {recordedActivityCategoryLabel} from '../../services/activityRecordedCategory';
import {formatRecipientCompletedMinor} from '../../services/recipientPaymentActivity';
import {canViewPaymentCertificate} from '../../services/paymentCertificateModel';
import type {ReceivedPaymentCard} from '../../services/receivedPaymentNotificationCards';
import type {ChallanReceipt} from '../../types/tax';

type Props={
  language:'en'|'bn';
  cards:readonly ReceivedPaymentCard[];
  onDismiss:()=>void;
  /** This resolver must enforce recipient authorization on the server, not reuse
   * the payer receipt reader or infer a certificate from notification rows. */
  loadRecipientCertificate:(paymentId:string)=>Promise<ChallanReceipt>;
  onReport:(card:ReceivedPaymentCard)=>void;
  onCorrection:(card:ReceivedPaymentCard)=>void;
};

/** Shared list-to-certificate UI. Mount with an owner-specific key, using the
 * complete scoped feed and the existing authorized report/correction handlers.
 * No account/SQL access or notice acknowledgement is invented by this view. */
export function ReceivedPaymentCardsModal({language,cards,onDismiss,loadRecipientCertificate,onReport,onCorrection}:Props){
  const bn=language==='bn';
  const tr=(en:string,translated:string)=>bn?translated:en;
  const [active,setActive]=useState<ReceivedPaymentCard|null>(null);
  const [receipt,setReceipt]=useState<ChallanReceipt|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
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
    if(!active&&triggerId.current)triggers.current.get(triggerId.current)?.focus({preventScroll:true});
  },[active]);
  const back=()=>{
    request.current++;setActive(null);setReceipt(null);setLoading(false);setError('');
  };
  const open=async(card:ReceivedPaymentCard)=>{
    const revision=++request.current;
    scroll.current=list.current?.closest<HTMLElement>('.taxpay-modal__body')?.scrollTop??scroll.current;
    setActive(card);setReceipt(null);setLoading(true);setError('');
    try{
      const next=await loadRecipientCertificate(card.paymentId);
      // A receipt for a different parent or payer-wide total is never shown.
      // This is defense in depth; the resolver must scope the entire document.
      const minor=Math.round(next.totalAmount*100);
      if(next.paymentTransactionId!==card.paymentId||!Number.isSafeInteger(minor)||
         BigInt(minor)!==card.amountMinor||!canViewPaymentCertificate(next))
        throw Error('Recipient certificate is not verified');
      if(revision===request.current)setReceipt(next);
    }catch{
      if(revision===request.current)setError(tr('The certificate could not be verified. Please retry.','সনদ যাচাই করা যায়নি। আবার চেষ্টা করুন।'));
    }finally{if(revision===request.current)setLoading(false);}
  };
  if(!cards.length&&!active)return null;
  const count=new Intl.NumberFormat(bn?'bn-BD':'en-BD').format(cards.length);
  const title=cards.every(card=>card.completed)
    ?cards.length===1?tr('A payment has been made on your behalf.','আপনার পক্ষ থেকে একটি পেমেন্ট করা হয়েছে।')
      :tr(count+' payments have been made on your behalf.','আপনার পক্ষ থেকে '+count+'টি পেমেন্ট করা হয়েছে।')
    :tr(count+' received payment records','প্রাপ্ত পেমেন্ট রেকর্ড '+count+'টি');
  const category=(card:ReceivedPaymentCard)=>card.serviceCodes.map(service=>recordedActivityCategoryLabel(service,language)).join(', ');
  return <TaxPayModal title={active?category(active):title} className={active?'receipt-modal':'taxpayer-authorization-modal'}
    onClose={onDismiss} onBack={active?back:undefined} backLabel={tr('Back','ফিরে যান')}
    closeIconLabel={tr('Close modal','বন্ধ করুন')} hideFooter={!active||!receipt} footer={<></>}>
    {!active?<div ref={list} className="space-y-3" data-testid="received-payment-card-list">
      <p className="text-sm text-taxpay-muted">{tr('Review your received payments below.','নিচে আপনার প্রাপ্ত পেমেন্ট দেখুন।')}</p>
      <p className="text-xs text-taxpay-muted">{tr('Recorded payments do not confirm Treasury settlement or tax credit.','নথিভুক্ত পেমেন্ট ট্রেজারি নিষ্পত্তি বা কর ক্রেডিট নিশ্চিত করে না।')}</p>
      {cards.map(card=><article key={card.paymentId} className="space-y-2 rounded-xl border border-taxpay-border p-3" data-testid="received-payment-card">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="font-semibold text-taxpay-text">{category(card)}</h3>
          <strong className="text-lg tabular-nums text-taxpay-primary">{formatRecipientCompletedMinor(card.amountMinor,language)}</strong>
        </div>
        <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-taxpay-muted">{tr('Facilitated by','যার মাধ্যমে পরিশোধ করা হয়েছে')}</dt>
            <dd className="break-words font-medium">{card.payerName??tr('Not available','পাওয়া যায়নি')}</dd></div>
          {card.assessmentYears.length>0&&<div><dt className="text-taxpay-muted">{tr('Assessment year','করবর্ষ')}</dt><dd>{card.assessmentYears.join(', ')}</dd></div>}
        </dl>
        <div className="flex flex-wrap justify-between gap-2 text-xs text-taxpay-muted">
          <time dateTime={card.createdAt}>{new Date(card.createdAt).toLocaleString(bn?'bn-BD':'en-GB',{timeZone:'Asia/Dhaka'})}</time>
          {!card.completed&&<span>{tr('Recorded — settlement not confirmed','নথিভুক্ত — নিষ্পত্তি নিশ্চিত নয়')}</span>}
          {card.rows.length>1&&<span>{new Intl.NumberFormat(bn?'bn-BD':'en-BD').format(card.rows.length)} {tr('tax items','কর আইটেম')}</span>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-taxpay-border pt-2">
          <button type="button" className="receipt-view__action receipt-view__action--secondary" onClick={()=>onReport(card)}>{tr('Report Payment','পেমেন্ট রিপোর্ট করুন')}</button>
          <button type="button" className="receipt-view__action receipt-view__action--primary" ref={element=>{if(element)triggers.current.set(card.paymentId,element);else triggers.current.delete(card.paymentId);}} onClick={()=>{triggerId.current=card.paymentId;void open(card);}}>{tr('View Certificate','সনদ দেখুন')}</button>
        </div>
      </article>)}
    </div>:<div ref={content}>
      {loading&&<p role="status">{tr('Verifying certificate…','সনদ যাচাই করা হচ্ছে…')}</p>}
      {error&&<div role="alert" className="space-y-3"><p>{error}</p><button type="button" className="receipt-view__action receipt-view__action--secondary" onClick={()=>void open(active)}>{tr('Retry','আবার চেষ্টা করুন')}</button></div>}
      {receipt&&<ReceiptView receipt={receipt} embedded certificate accountRecordView receivedNotificationActions={{onReport:()=>onReport(active),onCorrection:()=>onCorrection(active)}}/>}
    </div>}
  </TaxPayModal>;
}
