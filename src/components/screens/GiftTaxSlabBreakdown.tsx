import React from 'react';
import type {GiftTaxBreakdown} from '../../services/giftTaxEstimate';

interface Props {
  breakdown:GiftTaxBreakdown|null;
  language:'en'|'bn';
  formatAmount:(value:number)=>string;
}
const slabLabels=[
  ['First ৳5 lakh','প্রথম ৳৫ লক্ষ'],
  ['Next ৳10 lakh','পরবর্তী ৳১০ লক্ষ'],
  ['Next ৳20 lakh','পরবর্তী ৳২০ লক্ষ'],
  ['Remaining amount','অবশিষ্ট পরিমাণ'],
] as const;

/** The same calculation feeds the summary, existing preview and simulation
 * amount. No independent UI calculation or implication of an official assessment.
 */
export function GiftTaxSlabBreakdown({breakdown,language,formatAmount}:Props){
  const bn=language==='bn';
  const t=(en:string,bd:string)=>bn?bd:en;
  const money=(minor:number|undefined)=>minor===undefined?'—':'৳ '+formatAmount(minor/100);
  const rate=(value:number)=>new Intl.NumberFormat(bn?'bn-BD':'en-IN').format(value)+'%';
  const totals=[
    {key:'gift',label:t('Gift amount','দানের পরিমাণ'),value:breakdown?.giftMinor},
    {key:'exempt',label:t('Exempted amount','অব্যাহতিপ্রাপ্ত পরিমাণ'),value:breakdown?.exemptMinor},
    {key:'taxable',label:t('Taxable amount','করযোগ্য পরিমাণ'),value:breakdown?.taxableMinor},
    {key:'total',label:t('Estimated total payable','আনুমানিক মোট প্রদেয় কর'),value:breakdown?.taxMinor},
  ];
  return <details className="mt-3 min-w-0 rounded-lg border border-[var(--citizen-border,#dce5f0)] bg-[var(--citizen-surface,#fff)]" data-testid="gift-tax-slab-breakdown">
    <summary className="cursor-pointer p-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--citizen-primary,#2c5ead)]">
      {t('Tax slab breakdown','কর স্ল্যাবের বিস্তারিত')}
    </summary>
    <div className="min-w-0 border-t border-[var(--citizen-border,#dce5f0)] px-3 pb-3 pt-2 text-sm">
      <p className="gift-tax-lookup-notice" data-testid="gift-tax-annual-assumption">
        {t('Sample estimate assumes no prior non-exempt gifts in this donor’s financial year. The ৳20,000 annual allowance and other exemptions are not officially verified.','নমুনা হিসাবে এই দাতার আর্থিক বছরে পূর্ববর্তী কোনো করযোগ্য দান নেই ধরা হয়েছে। বার্ষিক ৳২০,০০০ অব্যাহতি ও অন্যান্য অব্যাহতি সরকারি তথ্য দিয়ে যাচাই করা হয়নি।')}
      </p>
      {!breakdown&&<p className="mt-2" role="status">{t('Enter a valid gift amount to see the calculation.','হিসাব দেখতে সঠিক দানের পরিমাণ লিখুন।')}</p>}
      {breakdown?.relationshipExempt&&<p className="mt-2 font-medium" data-testid="gift-tax-slab-exempt-rate">
        {rate(0)} — {t('Confirmed qualifying relationship (sample only)','নিশ্চিত যোগ্য সম্পর্ক (শুধু নমুনা)')}
      </p>}
      <dl className="mt-2" data-testid="gift-tax-breakdown-totals">
        {totals.map(({key,label,value})=><div key={key} className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 border-b border-[var(--citizen-border,#dce5f0)] py-2 last:border-0">
          <dt className={key==='total'?'font-semibold':''}>{label}</dt>
          <dd className="m-0 font-semibold tabular-nums break-all text-right" data-testid={'gift-slab-'+key}>{money(value)}</dd>
        </div>)}
      </dl>
      <div className="mt-2 border-t border-[var(--citizen-border,#dce5f0)] pt-2">
        <p className="font-semibold">{t('Progressive rates','ক্রমবর্ধমান করহার')}</p>
        <p className="gift-tax-lookup-notice">{t('Gift Tax Act, 1990 — Schedule (section 3).','দানকর আইন, ১৯৯০ — তফসিল (ধারা ৩)।')}</p>
        <dl className="mt-2">
          {([5,10,15,20] as const).map((value,index)=>{
            const slab=breakdown?.slabs[index];
            return <div key={value} className="border-b border-[var(--citizen-border,#dce5f0)] py-2 last:border-0" data-testid={'gift-slab-rate-'+value}>
              <dt className="flex flex-wrap justify-between gap-1 font-medium"><span>{slabLabels[index][bn?1:0]}</span><span>{rate(value)}</span></dt>
              <dd className="m-0 mt-1 flex flex-wrap justify-between gap-x-2 gap-y-1"><span>{t('Taxable','করযোগ্য')}</span><span className="tabular-nums break-all text-right" data-testid={'gift-slab-base-'+value}>{money(slab?.taxableMinor)}</span></dd>
              <dd className="m-0 flex flex-wrap justify-between gap-x-2 gap-y-1"><span>{t('Tax','কর')}</span><span className="tabular-nums break-all text-right" data-testid={'gift-slab-tax-'+value}>{money(slab?.taxMinor)}</span></dd>
            </div>;
          })}
        </dl>
      </div>
    </div>
  </details>;
}
