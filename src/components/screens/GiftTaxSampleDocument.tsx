import React,{useState} from 'react';
import {Download,Printer} from 'lucide-react';
import type {GiftTaxPaymentInput} from '../../services/giftTaxPaymentGateway';
import {giftTaxAssessmentYear} from '../../services/giftTaxDate';
import {maskTinForDisplay} from '../../services/tinDisplay';
import {downloadDisplayedCertificateSummary} from '../../services/receiptDocumentExport';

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
      <button type="button" className="receipt-view__action receipt-view__action--secondary" onClick={()=>{
        try{downloadDisplayedCertificateSummary('GIFT_TAX_SAMPLE_ONLY');setError(false);}catch{setError(true);}
      }}><Download size={18} aria-hidden="true"/>{t('Download sample','নমুনা ডাউনলোড')}</button>
      <button type="button" className="receipt-view__action receipt-view__action--secondary" onClick={()=>window.print()}>
        <Printer size={18} aria-hidden="true"/>{t('Print sample','নমুনা প্রিন্ট')}</button>
    </div>
    {error&&<p role="alert">{t('Unable to download the sample. Try again.','নমুনা ডাউনলোড করা যায়নি। আবার চেষ্টা করুন।')}</p>}
    <div className="receipt-view__paper print-card" lang={language}>
      <p className="gift-tax-sample-receipt__warning" role="note">{warning}</p>
      <header className="receipt-view__summary">
        <div className="receipt-view__summary-copy">
          <p className="receipt-view__eyebrow">{t('Demonstration document','প্রদর্শনের নথি')}</p>
          <h3>{t('Sample Gift Tax certificate','নমুনা দানকর সনদ')}</h3>
          <p>{t('Illustrative review only — not issued','শুধু নমুনা পর্যালোচনা — ইস্যু করা হয়নি')}</p>
        </div>
      </header>
      <section className="gift-tax-sample-receipt">
        <dl>{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd className="break-all">{value}</dd></div>)}</dl>
        <p className="gift-tax-sample-receipt__warning">{warning}</p>
      </section>
    </div>
    <button type="button" className="payment-lifecycle__secondary no-print" onClick={onBack}>
      {t('Back to payment result','পেমেন্টের ফলে ফিরুন')}
    </button>
  </div>;
}
