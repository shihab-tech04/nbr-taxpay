import React from 'react';
import { CATEGORY_LABELS } from '../../../data/paymentHeads';
import type { Language, PaymentCategory } from '../../../types/tax';
import { GUEST_COPY } from './constants';

export interface GuestPaymentHeaderAndBannerProps {
  language: Language;
  embedded: boolean;
  isWithholdingMode: boolean;
  category: PaymentCategory;
  step: 1 | 2 | 3 | 4;
  sourcePaymentId: string | null;
  legacySourceAmount: unknown;
}

export const GuestPaymentHeaderAndBanner: React.FC<GuestPaymentHeaderAndBannerProps> = ({
  language,
  embedded,
  isWithholdingMode,
  category,
  step,
  sourcePaymentId,
  legacySourceAmount,
}) => {
  const copy = GUEST_COPY[language];

  return (
    <>
      {sourcePaymentId && (
        <p role="status" data-testid="pay-again-reuse-notice" className="rounded-lg border border-taxpay-border bg-taxpay-light p-3 text-sm text-taxpay-dark">
          {language === 'bn' ? 'আগের পেমেন্ট থেকে তথ্য কপি করা হয়েছে: ' : 'Copied from previous payment: '}
          <strong className="break-all">{sourcePaymentId}</strong>.
          {' '}{language === 'bn' ? 'মূল পেমেন্ট অপরিবর্তিত। প্রতিটি করবর্ষ, পরিমাণ ও তথ্য যাচাই করুন।' : 'Original payment unchanged. Review every year, amount and taxpayer before submitting.'}
          {typeof legacySourceAmount === 'string' && (
            <span className="mt-2 block" data-testid="pay-again-legacy-note">
              {language === 'bn'
                ? 'পুরোনো রেকর্ডে পেমেন্ট খাতের আইডি ও করদাতার ধরন ছিল না। এগুলো নতুন করে নির্বাচন করুন। রেকর্ডকৃত পরিমাণ ৳' + legacySourceAmount + ' — খাত নির্বাচন করলে পরিমাণ প্রস্তাব করা হবে।'
                : 'This older record did not save the payment-head ID or income-tax classification. Choose them again. Original recorded amount: ৳' + legacySourceAmount + '. The amount is suggested after selecting a head.'}
            </span>
          )}
        </p>
      )}
      {!embedded && (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-taxpay-border pb-4">
            <div>
              <span className="text-sm font-semibold uppercase tracking-wider text-taxpay-primary">
                {isWithholdingMode ? copy.withholdingMode : copy.publicPortal}
              </span>
              <h1 className="text-2xl font-bold text-taxpay-dark">
                {isWithholdingMode ? copy.sourceTaxTitle : copy.paymentTitle}
              </h1>
              <p className="mt-0.5 text-sm text-taxpay-muted">{copy.intro}</p>
              <p className="mt-2 text-sm font-semibold text-taxpay-dark" aria-live="polite">
                {copy.selectedPurpose}:{' '}
                <span className="taxpay-service-value" data-payment-service={category}>
                  {language === 'bn' ? CATEGORY_LABELS[category]?.bn || copy.underReview : CATEGORY_LABELS[category]?.en || copy.underReview}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span aria-live="polite" className="rounded-md border border-taxpay-border bg-taxpay-light px-2.5 py-1 text-sm font-semibold text-taxpay-primary">
                {copy.stepOf(step)}
              </span>
            </div>
          </div>
          <ol aria-label={language === 'bn' ? 'পেমেন্ট ধাপ' : 'Payment steps'} className="mb-6 grid list-none grid-cols-2 gap-2 text-center text-sm font-semibold sm:grid-cols-4">
            {copy.steps.map((stepLabel, index) => (
              <li
                key={stepLabel}
                aria-current={step === index + 1 ? 'step' : undefined}
                className={`min-h-11 rounded border p-2 ${step >= index + 1 ? 'border-taxpay-primary bg-taxpay-primary text-white' : 'border-taxpay-border bg-taxpay-surface-subtle text-taxpay-text'}`}
              >
                {index + 1}. {stepLabel}
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  );
};
