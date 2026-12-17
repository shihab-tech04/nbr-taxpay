import {useContext, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Download, Printer} from 'lucide-react';
import {CertificateBrandHeader} from '../common/CertificateBrandHeader';
import {CertificateDocumentFooter} from '../common/CertificateDocumentFooter';
import '../../styles/payment-certificate-document.css';
import certificateStyles from '../../styles/payment-certificate-document.css?inline';
import type {GiftTaxPaymentInput} from '../../services/giftTaxPaymentGateway';
import {giftTaxAssessmentYear} from '../../services/giftTaxDate';
import {maskTinForDisplay} from '../../services/tinDisplay';
import {downloadDisplayedGiftTaxSample} from '../../services/receiptDocumentExport';
import {UiButton} from '../ui/Controls';
import {TaxPayModalFooterTarget} from '../ui/TaxPayModal';
import {PaymentJourneyFooter} from '../ui/PaymentJourneyFooter';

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
  const modalFooterTarget=useContext(TaxPayModalFooterTarget);
  const sampleHtml=()=>{
      const paper=paperRef.current;
      if(!paper)throw Error('Sample document not ready');
      // Use this exact sample paper only, never a different document in the
      // background of the modal. The shared styles and approved logos are retained.
      return '<!doctype html><html lang="'+language+'"><head><meta charset="utf-8">'+
        '<meta name="viewport" content="width=device-width, initial-scale=1">'+
        '<title>SIMULATION ONLY — Sample Gift Tax review</title>'+
        '<style>'+certificateStyles+
        '@page{size:A4 portrait;margin:12mm}body{font:13px/1.4 Poppins,Noto Sans Bengali,sans-serif;color:#172033;margin:0}'+
        '.receipt-view__paper{width:186mm;max-width:100%;box-sizing:border-box}.payment-certificate-document__brand-row{grid-template-columns:minmax(0,1fr) minmax(0,1.7fr) minmax(0,1fr)!important}.gift-tax-sample-receipt__warning{font-weight:bold;border:1px solid currentColor;padding:6px}'+
        'table{width:100%;border-collapse:collapse}th,td{padding:6px;border-bottom:1px solid #d4dce2;text-align:left}td:last-child{text-align:right}tr,header,footer{break-inside:avoid}'+
        '</style></head><body class="universal-certificate-capture">'+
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
      frame.onload=async()=>{
        try{
          const target=frame.contentWindow;
          if(!target||!frame.contentDocument)throw Error('Print document unavailable');
          await Promise.all(Array.from(frame.contentDocument.images).map(img=>img.decode()));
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
    [t('Description','বিবরণ'),input.description||'—'],
    [t('Remarks','মন্তব্য'),input.remarks||'—'],

    [t('Review status','পর্যালোচনার অবস্থা'),kind==='zero-review'
      ?t('Zero payable in sample — no payment initiated','নমুনায় শূন্য পরিশোধযোগ্য — কোনো পেমেন্ট শুরু হয়নি')
      :t('Sample payment record only — no settlement','শুধু নমুনা পেমেন্ট রেকর্ড — কোনো নিষ্পত্তি নয়')],
    ...(sampleReference?[[t('Sample reference','নমুনা রেফারেন্স'),sampleReference]]:[]),
  ];
  const footerActions=(
    <PaymentJourneyFooter
      className="payment-flow-embedded__footer-actions no-print"
      back={
        modalFooterTarget ? undefined : (
          <UiButton type="button" variant="outline" className="payment-lifecycle__secondary no-print" onClick={onBack}>
            {t('Back to payment result','পেমেন্টের ফলে ফিরুন')}
          </UiButton>
        )
      }
      next={
        <>
          <UiButton type="button" variant="outline" className="receipt-view__action receipt-view__action--secondary" onClick={printSample}>
            <Printer size={18} aria-hidden="true"/>{t('Print sample','নমুনা প্রিন্ট')}
          </UiButton>
          <UiButton type="button" className="tax-service-choice__continue" onClick={downloadSample} disabled={downloading} aria-busy={downloading}>
            <Download size={18} aria-hidden="true"/>{t('Download sample','নমুনা ডাউনলোড')}
          </UiButton>
        </>
      }
    />
  );
  return <div className="receipt-view receipt-view--page" data-testid="gift-tax-sample-certificate">
    {error&&<p role="alert">{t('Unable to download or print the sample. Try again.','নমুনা ডাউনলোড বা প্রিন্ট করা যায়নি। আবার চেষ্টা করুন।')}</p>}
    <div ref={paperRef} className="receipt-view__paper print-card" lang={language}>
      <article className="payment-certificate-document gift-tax-universal-sample space-y-4">
        <header className="payment-certificate-document__header" data-testid="universal-certificate-header">
          <CertificateBrandHeader language={language} title={t('Sample Gift Tax certificate','নমুনা দানকর সনদ')}
            subtitle={t('Illustrative review only — not issued','শুধু নমুনা পর্যালোচনা — ইস্যু করা হয়নি')}
            year={t('Assessment year','করবর্ষ')+': '+(giftTaxAssessmentYear(input.giftDate)??'—')}/>
        </header>
        <section className="gift-tax-sample-receipt">
          <dl className="gift-tax-sample-receipt__fields">{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd className="break-all">{value}</dd></div>)}</dl>
        </section>
        <section className="receipt-view__breakdown">
          <h3 className="receipt-view__section-title">{t('Payment breakdown','পেমেন্টের বিবরণ')}</h3>
          <table className="receipt-view__financial-table payment-certificate-document__table" data-testid="gift-tax-sample-breakdown">
            <thead><tr><th scope="col">{t('Description','বিবরণ')}</th><th scope="col" className="text-right">{t('Amount','পরিমাণ')}</th></tr></thead>
            <tbody><tr><th scope="row">{t('Gift amount','দানের পরিমাণ')}</th><td className="text-right">{money(input.giftAmountMinor)}</td></tr></tbody>
            <tfoot><tr><th scope="row">{t('Estimated Gift Tax','আনুমানিক দানকর')}</th><td className="text-right font-semibold">{money(input.estimatedTaxMinor)}</td></tr></tfoot>
          </table>
        </section>
        <CertificateDocumentFooter>
          <p data-testid="gift-tax-sample-disclosure">{warning}</p>
          <p>{t('No official verification QR is issued for this sample.','এই নমুনার জন্য কোনো সরকারি যাচাইকরণ কিউআর কোড ইস্যু করা হয় না।')}</p>
          <p className="payment-certificate-document__page-number">{t('Page 1 / 1','পৃষ্ঠা ১ / ১')}</p>
        </CertificateDocumentFooter>
      </article>
    </div>
    {modalFooterTarget ? createPortal(footerActions, modalFooterTarget) : footerActions}
  </div>;
}
