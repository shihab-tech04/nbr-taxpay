import React from 'react';
import { ReceiptText } from 'lucide-react';
import { amountInTakaWords } from '../../../services/amountInWords';
import type { GiftTaxBreakdown } from '../../../services/giftTaxEstimate';
import type { Language } from '../../../types/tax';
import { UiInput } from '../../ui/Controls';
import { GiftTaxSlabBreakdown } from '../GiftTaxSlabBreakdown';
import { GIFT_INPUT_CLASS, localToday } from './helpers';

export interface GiftTaxStep2FormProps {
  language: Language;
  dateOfGift: string;
  giftAmount: string;
  invalidGiftField: 'amount' | 'date' | null;
  formError: string;
  onDateChange: (value: string) => void;
  onAmountChange: (value: string) => void;
}

export const GiftTaxStep2Form: React.FC<GiftTaxStep2FormProps> = ({
  language,
  dateOfGift,
  giftAmount,
  invalidGiftField,
  formError,
  onDateChange,
  onAmountChange,
}) => {
  const t = (en: string, bd: string) => (language === 'bn' ? bd : en);
  return (
    <>
      <div className="gift-tax-details-intro">
        <h2 className="unified-taxpayer-workspace__heading">{t('Gift & tax information', 'দান ও করের তথ্য')}</h2>
        <p className="unified-taxpayer-workspace__subheading">{t('Enter and review the details of the gift.', 'দানের বিবরণ লিখুন ও যাচাই করুন।')}</p>
      </div>
      <div className="gift-tax-details-grid">
        <div>
          <label htmlFor="gift-tax-date" className="gift-tax-field-label">
            {t('Date of gift', 'দানের তারিখ')} *
          </label>
          <UiInput
            id="gift-tax-date"
            className={GIFT_INPUT_CLASS}
            type="date"
            max={localToday()}
            value={dateOfGift}
            required
            aria-invalid={invalidGiftField === 'date'}
            aria-describedby={invalidGiftField === 'date' ? 'gift-tax-date-error' : undefined}
            onChange={(event) => onDateChange(event.target.value)}
          />
          {invalidGiftField === 'date' && (
            <p id="gift-tax-date-error" role="alert" className="unified-taxpayer-workspace__error">
              {formError}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="gift-tax-amount" className="gift-tax-field-label">
            {t('Gift amount (৳)', 'দানের পরিমাণ (৳)')} *
          </label>
          <UiInput
            id="gift-tax-amount"
            className={GIFT_INPUT_CLASS}
            inputMode="decimal"
            autoComplete="off"
            placeholder="2500000"
            value={giftAmount}
            required
            aria-invalid={invalidGiftField === 'amount'}
            aria-describedby={invalidGiftField === 'amount' ? 'gift-tax-amount-error' : undefined}
            onChange={(event) => onAmountChange(event.target.value)}
          />
          {invalidGiftField === 'amount' && (
            <p id="gift-tax-amount-error" role="alert" className="unified-taxpayer-workspace__error">
              {formError}
            </p>
          )}
        </div>
      </div>
      {formError && !invalidGiftField && (
        <p role="alert" className="unified-taxpayer-workspace__error">
          {formError}
        </p>
      )}
      <p className="gift-tax-lookup-notice">
        {t(
          'Where applicable, the estimate assumes the annual ৳20,000 allowance is available. Prior gifts and official exemption eligibility are not verified.',
          'প্রযোজ্য ক্ষেত্রে বার্ষিক ২০,০০০ টাকার অব্যাহতি অব্যবহৃত ধরে হিসাব করা হয়। আগের দান ও সরকারি অব্যাহতির যোগ্যতা যাচাই করা হয়নি।',
        )}
      </p>
    </>
  );
};

export interface GiftTaxStep2SummaryRailProps {
  language: Language;
  estimatedTax: number | null;
  assessmentYear: string | null;
  breakdown: GiftTaxBreakdown | null;
  relationshipExempt: boolean;
  previewRateLabel: string;
  eligibilityLabel: string;
  claimStatusLabel: string;
  formatNumber: (value: number) => string;
}

export const GiftTaxStep2SummaryRail: React.FC<GiftTaxStep2SummaryRailProps> = ({
  language,
  estimatedTax,
  assessmentYear,
  breakdown,
  relationshipExempt,
  previewRateLabel,
  eligibilityLabel,
  claimStatusLabel,
  formatNumber,
}) => {
  const t = (en: string, bd: string) => (language === 'bn' ? bd : en);
  const line = (label: string, value: React.ReactNode) => (
    <div className="flex items-start justify-between gap-3 border-b border-taxpay-border py-2.5 last:border-0">
      <dt className="text-sm text-taxpay-muted">{label}</dt>
      <dd className="min-w-0 break-words text-right text-sm font-semibold text-taxpay-text">{value}</dd>
    </div>
  );

  return (
    <aside className="unified-taxpayer-workspace__rail gift-tax-aside payment-form-summary" data-testid="gift-tax-payment-summary">
      <h3 className="unified-taxpayer-workspace__rail-title">
        <ReceiptText size={17} aria-hidden="true" />
        {t('Payment summary', 'পেমেন্ট সারসংক্ষেপ')}
      </h3>
      <p className="payment-form-summary__eyebrow">{t('Estimated gift tax', 'আনুমানিক দানকর')}</p>
      <p className="payment-form-summary__total" data-testid="gift-tax-estimate" aria-live="polite" aria-atomic="true">
        {estimatedTax === null ? '—' : '৳ ' + formatNumber(estimatedTax)}
      </p>
      <p className="payment-form-summary__amount-words">{amountInTakaWords(estimatedTax, language) ?? '—'}</p>
      <dl className="gift-tax-summary-lines payment-form-summary__rows">
        {line(
          t('Assessment year', 'করবর্ষ'),
          <output data-testid="gift-details-assessment-year" aria-live="polite">
            {assessmentYear ?? '—'}
          </output>,
        )}
        {line(t('Total gift amount', 'মোট দানের পরিমাণ'), <span data-testid="gift-summary-gift">{breakdown === null ? '—' : '৳ ' + formatNumber(breakdown.giftMinor / 100)}</span>)}
        {line(
          relationshipExempt ? t('Claimed exempted amount (sample)', 'দাবিকৃত অব্যাহতিপ্রাপ্ত পরিমাণ (নমুনা)') : t('Standard exempted amount (estimate)', 'সাধারণ অব্যাহতিপ্রাপ্ত পরিমাণ (আনুমানিক)'),
          <span data-testid="gift-summary-exempt">{breakdown === null ? '—' : '৳ ' + formatNumber(breakdown.exemptMinor / 100)}</span>,
        )}
        {line(t('Taxable amount', 'করযোগ্য পরিমাণ'), <span data-testid="gift-summary-taxable">{breakdown === null ? '—' : '৳ ' + formatNumber(breakdown.taxableMinor / 100)}</span>)}
        {line(t('Applicable Gift Tax percentage', 'প্রযোজ্য দানকরের হার'), previewRateLabel)}
        {line(t('Relationship exemption', 'সম্পর্কভিত্তিক অব্যাহতি'), <span data-testid="gift-exemption-summary">{eligibilityLabel}</span>)}
        {line(
          t('Exemption claim', 'অব্যাহতির দাবি'),
          <span role="status" data-testid="gift-claim-summary">
            {claimStatusLabel}
          </span>,
        )}
      </dl>
      <GiftTaxSlabBreakdown breakdown={breakdown} language={language} formatAmount={formatNumber} />
    </aside>
  );
};
