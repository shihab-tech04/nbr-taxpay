import React,{useRef,useState} from 'react';
import {Download,Printer} from 'lucide-react';
import type {GiftTaxPaymentInput} from '../../services/giftTaxPaymentGateway';
import {giftTaxAssessmentYear} from '../../services/giftTaxDate';
import {maskTinForDisplay} from '../../services/tinDisplay';
import {downloadDisplayedGiftTaxSample} from '../../services/receiptDocumentExport';

interface Props {
  language:'en'|'bn';
  input:GiftTaxPaymentInput;
  kind:'zero-review'|'payment-review';
  relationship:string;
  sampleReference?:string;
  onBack:()=>void;
}

/** Demonstration summary only. This is deliberately not the official
 * PaymentCertificateDocument and cannot be used to establish exemption,
 * payment, official issuance, treasury settlement or donor credit. */
export function GiftTaxSampleDocument({language,input,kind,relationship,sampleReference,onBack}:Props){
  const bn=language==='bn';
  const t=(en:string,bd:string)=>bn?bd:en;
  const [error,setError]=useState(false);
  const [downloading,setDownloading]=useState(false);
  const paperRef=useRef<HTMLDivElement>(null);
  const sampleHtml=()=>{
      const paper=paperRef.current;
      if(!paper)throw Error('Sample document not ready');
      // Use this exact sample paper only, never a different document in the
      // background of the modal. The exported file has no external resources.
      return '<!doctype html><html lang="'+language+'"><head><meta charset="utf-8">'+
        '<meta name="viewport" content="width=device-width, initial-scale=1">'+
        '<title>SIMULATION ONLY — Sample Gift Tax review</title>'+
        '<style>@page{size:A4;margin:12mm}body{font:16px/1.6 sans-serif;color:#172033;max-width:760px;margin:24px auto;padding:16px}'+
        'h3{font-size:24px;margin:8px 0}dl>div{display:flex;justify-content:space-between;gap:24px;border-bottom:1px solid #ddd;padding:8px 0}'+
        'dd{margin:0;text-align:right;overflow-wrap:anywhere}.gift-tax-sample-receipt__warning{font-weight:bold;border:2px solid currentColor;padding:10px}'+
        '@media(max-width:480px){dl>div{display:block}dd{text-align:left}}</style></head><body>'+
        paper.outerHTML+'</body></html>';
  };
  const downloadSample=async()=>{
    if(downloading)return;
    setDownloading(true);setError(false);
    try{
      if(!paperRef.current)throw Error('Sample document not ready');
      await downloadDisplayedGiftTaxSample(paperRef.current);
    }catch{setError(true);}
    finally{setDownloading(false);}
  };
  const printSample=()=>{
    try{
      const html=sampleHtml();
      // Print only the marked sample paper, not the surrounding account or modal.
      document.getElementById('gift-tax-sample-print-frame')?.remove();
      const frame=document.createElement('iframe');
      frame.id='gift-tax-sample-print-frame';
      frame.title=t('Sample document print','নমুনা নথি প্রিন্ট');
      frame.style.cssText='position:absolute;width:0;height:0;border:0;left:0;top:0';
      frame.onload=()=>{
        try{
          const target=frame.contentWindow;
          if(!target)throw Error('Print document unavailable');
          target.addEventListener('afterprint',()=>frame.remove(),{once:true});
          target.focus();
          target.print();
        }catch{frame.remove();setError(true);}
      };
      frame.srcdoc=html;
      document.body.appendChild(frame);
      setError(false);
    }catch{setError(true);}
  };
  const money=(minor:number)=>'৳ '+new Intl.NumberFormat(bn?'bn-BD':'en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(minor/100);
  const warning=t('SIMULATION ONLY — NOT AN OFFICIAL CERTIFICATE. No government issuance, tax payment, legal exemption, Treasury settlement or donor credit is established.',
    'শুধু সিমুলেশন — সরকারি সনদ নয়। সরকারি ইস্যু, কর পরিশোধ, আইনগত অব্যাহতি, ট্রেজারি নিষ্পত্তি বা দাতার কর ক্রেডিট প্রতিষ্ঠিত হয়নি।');
  const rows=[
    [t('Donor','দাতা'),input.donor.name+' · '+maskTinForDisplay(input.donor.tin)],
    [t('Donee','গ্রহীতা'),input.donee.name+' · '+maskTinForDisplay(input.donee.tin)],
    [t('Relationship','সম্পর্ক'),relationship],
    [t('Gift date','দানের তারিখ'),input.giftDate],
    [t('Assessment year','করবর্ষ'),giftTaxAssessmentYear(input.giftDate)??'—'],
    [t('Gift amount','দানের পরিমাণ'),money(input.giftAmountMinor)],
    [t('Estimated Gift Tax','আনুমানিক দানকর'),money(input.estimatedTaxMinor)],
    [t('Review status','পর্যালোচনার অবস্থা'),kind==='zero-review'
      ?t('Zero payable in sample — no payment initiated','নমুনায় শূন্য পরিশোধযোগ্য — কোনো পেমেন্ট শুরু হয়নি')
      :t('Sample payment record only — no settlement','শুধু নমুনা পেমেন্ট রেকর্ড — কোনো নিষ্পত্তি নয়')],
    ...(sampleReference?[[t('Sample reference','নমুনা রেফারেন্স'),sampleReference]]:[]),
  ];
  return <div className="receipt-view receipt-view--page" data-testid="gift-tax-sample-certificate">
    <div className="receipt-view__actions no-print">
      <button type="button" className="receipt-view__action receipt-view__action--secondary" onClick={downloadSample} disabled={downloading} aria-busy={downloading}><Download size={18} aria-hidden="true"/>{t('Download sample','নমুনা ডাউনলোড')}</button>
      <button type="button" className="receipt-view__action receipt-view__action--secondary" onClick={printSample}>
        <Printer size={18} aria-hidden="true"/>{t('Print sample','নমুনা প্রিন্ট')}</button>
    </div>
    {error&&<p role="alert">{t('Unable to download or print the sample. Try again.','নমুনা ডাউনলোড বা প্রিন্ট করা যায়নি। আবার চেষ্টা করুন।')}</p>}
    <div ref={paperRef} className="receipt-view__paper print-card" lang={language}>
      <p className="gift-tax-sample-receipt__warning" role="note">{warning}</p>
      <header className="receipt-view__summary">
        <div className="receipt-view__summary-copy">
          <p className="receipt-view__eyebrow">{t('Demonstration document','প্রদর্শনের নথি')}</p>
          <h3>{t('Sample Gift Tax certificate','নমুনা দানকর সনদ')}</h3>
          <p>{t('Illustrative review only — not issued','শুধু নমুনা পর্যালোচনা — ইস্যু করা হয়নি')}</p>
        </div>
      </header>
      <section className="gift-tax-sample-receipt">
        <dl className="gift-tax-sample-receipt__fields">{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd className="break-all">{value}</dd></div>)}</dl>
        <p className="gift-tax-sample-receipt__warning">{warning}</p>
      </section>
    </div>
    <button type="button" className="payment-lifecycle__secondary no-print" onClick={onBack}>
      {t('Back to payment result','পেমেন্টের ফলে ফিরুন')}
    </button>
  </div>;
}
