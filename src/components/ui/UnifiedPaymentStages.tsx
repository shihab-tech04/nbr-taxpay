import React from 'react';
import { ArrowRight, FileText } from 'lucide-react';
import { maskTinForDisplay } from '../../services/tinDisplay';
import { TaxPayUnifiedTable } from './TaxPayDataTable';
import {
  UnifiedFinalPreview,
  UnifiedFinalPreviewAllocationTable,
  UnifiedFinalPreviewCard,
  UnifiedFinalPreviewTotal,
} from './UnifiedFinalPreview';
type Language = 'en' | 'bn';
type Content = React.ReactNode;

export {
  UnifiedFinalPreview,
  UnifiedFinalPreviewAllocationTable,
  UnifiedFinalPreviewCard,
  UnifiedFinalPreviewTotal,
};

export function PaymentReviewTotal({ language, amount, formatted, label, testId = 'unified-v5-payment-total', outputTestId, wordsTestId = 'unified-v5-total-in-words' }: {
  language: Language; amount: number; formatted: Content; label?: Content; testId?: string; outputTestId?: string; wordsTestId?: string;
}) {
  return (
    <UnifiedFinalPreviewTotal
      language={language}
      amount={amount}
      formatted={formatted}
      label={label}
      testId={testId}
      outputTestId={outputTestId}
      wordsTestId={wordsTestId}
    />
  );
}
export function PaymentChannelScreen({ language, children, actions, testId = 'unified-v5-payment-channel-screen', className = '' }: {
  language: Language; children: Content; actions?: Content; testId?: string; className?: string;
}) {
  const headingId = testId === 'unified-v5-payment-channel-screen' ? 'unified-v5-payment-channel-heading' : testId + '-heading';
  return <section className={['payment-review payment-review--unified-v5 unified-v5-payment-channel', className].filter(Boolean).join(' ')}
    data-testid={testId} aria-labelledby={headingId}>
    <div className="payment-review__main">
      <section className="payment-review__panel">
        <div className="payment-review__section-title">
          <div><h2 id={headingId}>{language === 'bn' ? 'পেমেন্ট চ্যানেল বেছে নিন' : 'Choose payment channel'}</h2>
            <p>{language === 'bn' ? 'অনলাইন পেমেন্ট অথবা ব্যাংক শাখা বেছে নিন' : 'Choose online payment or a bank branch'}</p></div>
        </div>
        {children}
      </section>
      {actions}
    </div>
  </section>;
}
export function PaymentConfirmationLayout({
  children,
  sectionTestId,
  ariaLabel,
}: {
  children: Content;
  sectionTestId?: string;
  ariaLabel?: string;
}) {
  return <div className="payment-flow-embedded__confirmation-layout">
    <section
      className="payment-lifecycle"
      data-testid={sectionTestId}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabel ? undefined : 'payment-lifecycle-title'}
      aria-live={sectionTestId ? 'polite' : undefined}
    >
      {children}
    </section>
  </div>;
}
export function WalkInChallanAction({ language, onOpen, children }: { language: Language; onOpen: () => void; children?: Content }) {
  return <div className="walkin-result-challan no-print" data-testid="walkin-challan-action">
    <button type="button" className="payment-lifecycle__primary" onClick={onOpen}>
      <FileText size={17} aria-hidden="true"/>{language === 'bn' ? 'পেমেন্ট সনদ' : 'Payment certificate'}<ArrowRight size={17} aria-hidden="true"/>
    </button>
    {children}
  </div>;
}
export function WalkInResultBenefits({
  language,
  onSignIn,
  onSkip,
  footnote,
}: {
  language: Language;
  onSignIn: () => void;
  onSkip: () => void;
  footnote?: Content;
}) {
  return <aside className="walkin-result-benefits no-print" data-testid="walkin-result-benefits" aria-labelledby="walkin-result-benefits-title">
    <h3 id="walkin-result-benefits-title">{language === 'bn' ? 'সহজকর অ্যাকাউন্টে আরও সুবিধা' : 'Get more with a Sohojkor account'}</h3>
    <ul>
      <li>{language === 'bn' ? 'উপলব্ধ পেমেন্ট সনদ দেখুন' : 'Access payment certificates'}</li>
      <li>{language === 'bn' ? 'আগের পেমেন্ট রেকর্ড ও চালান দেখুন' : 'View previous payment records and challans'}</li>
      <li>{language === 'bn' ? 'পেমেন্টের ইতিহাস অনুসরণ করুন' : 'Track payment history'}</li>
    </ul>
    <div className="walkin-result-benefits__actions">
      <button type="button" className="walkin-postpayment-login__signin" onClick={onSignIn}>{language === 'bn' ? 'লগইন' : 'Login'} <ArrowRight size={16} aria-hidden="true" /></button>
      <button type="button" className="walkin-postpayment-login__skip" onClick={onSkip}>{language === 'bn' ? 'লগইন ছাড়াই চালিয়ে যান' : 'Continue without login'}</button>
    </div>
    <p>{footnote ?? (language === 'bn' ? 'এই ওয়াক-ইন পেমেন্ট স্বয়ংক্রিয়ভাবে কোনো অ্যাকাউন্টে যুক্ত হবে না।' : 'This walk-in payment is not automatically linked to an account.')}</p>
  </aside>;
}

/** Approved shared Final Preview payment details and payer card.
 *  Each payment service retains its own validated allocation/contact fields. */
export function PaymentReviewDetails({ language, children, actions, headingId = 'unified-v3-review-title', testId = 'unified-v3-payment-details' }: {
  language: Language; children: Content; actions?: Content; headingId?: string; testId?: string;
}) {
  return (
    <UnifiedFinalPreviewCard
      language={language}
      actions={actions}
      headingId={headingId}
      testId={testId}
    >
      {children}
    </UnifiedFinalPreviewCard>
  );
}
export function PaymentPayerDetails({ language, children, extra, facilitator = false, accountDetails, summaryFields, title, actions, hideHint = false, headingId = 'payment-final-payer-title', testId, className = '' }: {
  language: Language; children?: Content; extra?: Content; facilitator?: boolean;
  accountDetails?: {name:string;tin:string;mobile:string;email:string;paymentEmail?:string};
  summaryFields?: readonly {label:string;value:Content;fullWidth?:boolean}[];
  title?: Content; actions?: Content; hideHint?: boolean;
  headingId?: string; testId?: string; className?: string;
}) {
  const headingText = title ?? (facilitator ? (language === 'bn' ? 'সহায়তাকারীর তথ্য' : 'Facilitator details') : (language === 'bn' ? 'পরিশোধকারীর তথ্য' : 'Payer details'));
  return <section className={['payment-review__panel payment-review__payer', className].filter(Boolean).join(' ')} aria-labelledby={headingId} data-testid={testId}>
    <div className="payment-review__section-title">
      <div><h2 id={headingId}>{headingText}</h2></div>
      {actions}
    </div>
    {accountDetails ? <dl data-testid="signed-in-facilitator-details" className="account-taxpayer-summary__fields grid grid-cols-1 gap-x-5 gap-y-3 p-3 sm:grid-cols-2">
      {([
        [language === 'bn' ? 'সহায়তাকারীর নাম' : 'Facilitator name', accountDetails.name],
        [language === 'bn' ? 'সহায়তাকারীর টিআইএন' : 'Facilitator TIN', maskTinForDisplay(accountDetails.tin)],
        [language === 'bn' ? 'মোবাইল নম্বর' : 'Mobile number', accountDetails.mobile],
        [language === 'bn' ? 'ইমেইল ঠিকানা' : 'Email address', accountDetails.email],
      ] as const).map(([label,value]) => <div key={label} className="min-w-0">
        <dt className="text-sm font-normal text-slate-600">{label}</dt>
        <dd className="mt-1 break-words text-sm font-semibold text-slate-800">{value || (language === 'bn' ? 'পাওয়া যায়নি' : 'Not provided')}</dd>
      </div>)}
      {accountDetails.paymentEmail && <div className="min-w-0 col-span-full">
        <dt className="text-sm font-normal text-slate-600">{language === 'bn' ? 'পেমেন্টের যোগাযোগের ইমেইল' : 'Payment contact email'}</dt>
        <dd data-testid="restored-payment-contact-email" className="mt-1 break-words text-sm font-semibold text-slate-800">{accountDetails.paymentEmail}</dd>
      </div>}
    </dl> : summaryFields ? <div className="unified-v3-review__table-wrap">
      <TaxPayUnifiedTable className="unified-v3-review__table unified-v3-review__table--kv gift-tax-kv-table"
        aria-label={typeof headingText === 'string' ? headingText : undefined}>
        <tbody>
          {summaryFields.map(field => <tr key={field.label}>
            <th scope="row">{field.label}</th>
            <td>{field.value || '—'}</td>
          </tr>)}
        </tbody>
      </TaxPayUnifiedTable>
    </div> : <>
    {!hideHint && <p className="unified-v5-payer-hint">{facilitator ? (language === 'bn' ? 'সহায়তাকারীর তথ্য পেমেন্ট সার্টিফিকেটে দেখানো হবে।' : 'Facilitator information will appear on the payment certificate.') : (language === 'bn' ? 'পরিশোধকারীর তথ্য পেমেন্ট সার্টিফিকেটে দেখানো হবে।' : 'Payer information will appear on the payment certificate.')}</p>}
    <div className="payment-identity__fields">{children}</div>
    {extra}
    </>}
  </section>;
}
export function PaymentConfirmationHeading({ state, icon, children }: {
  state: 'pending' | 'failed' | 'complete' | 'running'; icon: Content; children: Content;
}) {
  return <div className={'payment-lifecycle__heading payment-lifecycle__heading--' + state}>
    <span className="payment-lifecycle__symbol" aria-hidden="true">{icon}</span>
    <div><h2 id="payment-lifecycle-title">{children}</h2></div>
  </div>;
}
export function PaymentConfirmationOverview({ language, amount, children }: { language: Language; amount: Content; children: Content }) {
  return <div className="payment-lifecycle__overview">
    <div><span>{language === 'bn' ? 'মোট পরিশোধ' : 'Amount'}</span><strong>{amount}</strong></div>
    {children}
  </div>;
}
