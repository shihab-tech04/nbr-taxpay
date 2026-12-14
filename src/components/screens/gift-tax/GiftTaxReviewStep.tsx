import React from 'react';
import { Pencil } from 'lucide-react';
import { paymentRemarksLabel } from '../../../services/challanRemarks';
import type { GiftTaxBreakdown } from '../../../services/giftTaxEstimate';
import type { GiftTaxPayerLabels } from '../../../services/giftTaxPayerPresentation';
import { maskTinForDisplay } from '../../../services/tinDisplay';
import type { Language } from '../../../types/tax';
import { UiButton } from '../../ui/Controls';
import { TaxPayUnifiedTable } from '../../ui/TaxPayDataTable';
import { PaymentPayerDetails, PaymentReviewDetails, PaymentReviewTotal, UnifiedFinalPreview } from '../../ui/UnifiedPaymentStages';
import { selectedNameMask, type Person } from './helpers';

export interface GiftTaxReviewStepProps {
  language: Language;
  donor: Person | null;
  donee: Person | null;
  donorTaxZone: string | null;
  donorTaxCircle: string | null;
  doneeTaxZone: string | null;
  doneeTaxCircle: string | null;
  unavailableJurisdictionLabel: string;
  dateOfGift: string;
  canRunGiftSimulation: boolean;
  assessmentYear: string | null;
  doneeClassLabel: string | null;
  parsedAmount: number | null;
  showPaymentRemarks: boolean;
  declaredRoleLabel: string;
  eligibilityLabel: string;
  claimStatusLabel: string;
  breakdown: GiftTaxBreakdown | null;
  previewRateLabel: string;
  estimatedTax: number | null;
  facilitating: boolean;
  previewContactHeading: string;
  contactNameLabel: string;
  contactPhoneLabel: string;
  contactTinLabel: string;
  payerLabels: GiftTaxPayerLabels;
  payerName: string;
  receiptPhone: string;
  receiptEmail: string;
  payerTin: string;
  remarks: string;
  formError: string;
  formatNumber: (value: number) => string;
  onEditStep1: () => void;
  onEditStep2: () => void;
  onEditPayer: () => void;
  onRequestClose: () => void;
}

export const GiftTaxReviewStep: React.FC<GiftTaxReviewStepProps> = ({
  language,
  donor,
  donee,
  donorTaxZone,
  donorTaxCircle,
  doneeTaxZone,
  doneeTaxCircle,
  unavailableJurisdictionLabel,
  dateOfGift,
  canRunGiftSimulation,
  assessmentYear,
  doneeClassLabel,
  parsedAmount,
  showPaymentRemarks,
  declaredRoleLabel,
  eligibilityLabel,
  claimStatusLabel,
  breakdown,
  previewRateLabel,
  estimatedTax,
  facilitating,
  previewContactHeading,
  contactNameLabel,
  contactPhoneLabel,
  contactTinLabel,
  payerLabels,
  payerName,
  receiptPhone,
  receiptEmail,
  payerTin,
  remarks,
  formError,
  formatNumber,
  onEditStep1,
  onEditStep2,
  onEditPayer,
  onRequestClose,
}) => {
  const t = (en: string, bd: string) => (language === 'bn' ? bd : en);

  return (
    <div className="payment-flow-embedded--unified gift-tax-approved-flow gift-tax-preview" data-testid="gift-tax-review">
      <section className="payment-review payment-review--unified-v5" aria-labelledby="gift-tax-review-heading">
        <div className="payment-review__main">
          <UnifiedFinalPreview>
          <PaymentReviewDetails
            language={language}
            headingId="gift-tax-review-heading"
            testId="unified-v3-gift-payment-details"
            actions={
              <div className="unified-v3-review__actions">
                <UiButton variant="outline" onClick={onEditStep1}>
                  <Pencil size={14} aria-hidden="true" />
                  {t('Donor / Donee', 'দাতা / গ্রহীতা')}
                </UiButton>
                <UiButton variant="outline" aria-label={t('Edit gift information', 'দানের তথ্য সম্পাদনা')} onClick={onEditStep2}>
                  <Pencil size={14} aria-hidden="true" />
                  {t('Gift & amount', 'দান ও পরিমাণ')}
                </UiButton>
              </div>
            }
          >
            <div className="unified-v3-review__table-wrap">
              <TaxPayUnifiedTable className="unified-v3-review__table gift-tax-approved-table gift-tax-parties-table" aria-label={t('Donor and donee information', 'দাতা ও গ্রহীতার তথ্য')}>
                <thead>
                  <tr>
                    <th scope="col">{t('Field', 'বিবরণ')}</th>
                    <th scope="col">{t('Donor', 'দাতা')}</th>
                    <th scope="col">{t('Donee', 'গ্রহীতা')}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">{t('Masked name', 'মাস্ককৃত নাম')}</th>
                    <td data-testid="gift-preview-donor-name">{selectedNameMask(donor?.name ?? '')}</td>
                    <td data-testid="gift-preview-donee-name">{selectedNameMask(donee?.name ?? '')}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Masked TIN', 'মাস্ককৃত টিআইএন')}</th>
                    <td data-testid="gift-preview-donor">{maskTinForDisplay(donor?.tin)}</td>
                    <td data-testid="gift-preview-donee">{maskTinForDisplay(donee?.tin)}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Tax zone', 'কর অঞ্চল')}</th>
                    <td data-testid="gift-preview-zone">{donorTaxZone || unavailableJurisdictionLabel}</td>
                    <td data-testid="gift-preview-donee-zone">{doneeTaxZone || unavailableJurisdictionLabel}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Tax circle', 'কর সার্কেল')}</th>
                    <td data-testid="gift-preview-circle">{donorTaxCircle || unavailableJurisdictionLabel}</td>
                    <td data-testid="gift-preview-donee-circle">{doneeTaxCircle || unavailableJurisdictionLabel}</td>
                  </tr>
                </tbody>
              </TaxPayUnifiedTable>
            </div>
            <div className="unified-v3-review__table-wrap">
              <TaxPayUnifiedTable className="unified-v3-review__table unified-v3-review__table--kv gift-tax-kv-table" aria-label={t('Gift information', 'দানের তথ্য')}>
                <thead>
                  <tr>
                    <th scope="col" colSpan={2}>
                      {t('Gift information', 'দানের তথ্য')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">{t('Date of gift', 'দানের তারিখ')}</th>
                    <td data-testid="gift-preview-date">{dateOfGift}</td>
                  </tr>
                  <tr>
                    <th scope="row">{canRunGiftSimulation ? t('Assessment year (sample)', 'করবর্ষ (নমুনা)') : t('Assessment year', 'করবর্ষ')}</th>
                    <td data-testid="gift-preview-assessment-year">{assessmentYear ?? '—'}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Relationship', 'সম্পর্ক')}</th>
                    <td data-testid="gift-preview-relationship">{doneeClassLabel}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Gift amount', 'দানের পরিমাণ')}</th>
                    <td data-testid="gift-preview-gift-amount">{'৳ ' + formatNumber(parsedAmount ?? 0)}</td>
                  </tr>
                  {showPaymentRemarks && (
                    <tr>
                      <th scope="row">{t('Declared role', 'ঘোষিত ভূমিকা')}</th>
                      <td data-testid="gift-role-preview">{declaredRoleLabel}</td>
                    </tr>
                  )}
                  <tr>
                    <th scope="row">{t('Tax liability belongs to', 'কর দায় যাঁর')}</th>
                    <td>
                      {t('Donor', 'দাতা')} ({selectedNameMask(donor?.name ?? '')})
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Through', 'মাধ্যম')}</th>
                    <td>{selectedNameMask(donee?.name ?? '')}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('On behalf of', 'যার পক্ষে')}</th>
                    <td>{selectedNameMask(donor?.name ?? '')}</td>
                  </tr>
                </tbody>
              </TaxPayUnifiedTable>
            </div>
            <div className="unified-v3-review__table-wrap">
              <TaxPayUnifiedTable className="unified-v3-review__table unified-v3-review__table--kv gift-tax-kv-table" aria-label={t('Tax calculation', 'কর হিসাব')}>
                <thead>
                  <tr>
                    <th scope="col" colSpan={2}>
                      {t('Tax calculation', 'কর হিসাব')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">{t('Relationship exemption', 'সম্পর্কভিত্তিক অব্যাহতি')}</th>
                    <td data-testid="gift-exemption-preview">{eligibilityLabel}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Exemption claim', 'অব্যাহতির দাবি')}</th>
                    <td data-testid="gift-claim-preview">{claimStatusLabel}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Exempted amount', 'অব্যাহতিপ্রাপ্ত পরিমাণ')}</th>
                    <td data-testid="gift-preview-exempt">{breakdown === null ? '—' : '৳ ' + formatNumber(breakdown.exemptMinor / 100)}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Taxable amount', 'করযোগ্য পরিমাণ')}</th>
                    <td data-testid="gift-preview-taxable">{breakdown === null ? '—' : '৳ ' + formatNumber(breakdown.taxableMinor / 100)}</td>
                  </tr>
                  <tr>
                    <th scope="row">{t('Applicable tax rate', 'প্রযোজ্য করের হার')}</th>
                    <td data-testid="gift-preview-rates">{previewRateLabel}</td>
                  </tr>
                </tbody>
              </TaxPayUnifiedTable>
            </div>
            <p className="gift-tax-lookup-notice" data-testid="gift-preview-metadata-notice">
              {t(
                'Jurisdiction is shown from the selected donor’s and donee’s available demo profile or matching linked profile. The assessment year is projected from the gift date; this is not an official assessment.',
                'নির্বাচিত দাতা ও গ্রহীতার ডেমো প্রোফাইল বা মিলে যাওয়া সংযুক্ত প্রোফাইলে থাকা কর অঞ্চল ও সার্কেল দেখানো হয়। দানের তারিখ থেকে করবর্ষ নির্ধারণ করা হয়েছে; এই হিসাব সরকারি কর নির্ধারণ নয়।',
              )}
            </p>
          </PaymentReviewDetails>
          <PaymentReviewTotal
            language={language}
            label={t('Estimated Gift Tax total', 'আনুমানিক দানকরের মোট')}
            amount={estimatedTax ?? 0}
            formatted={'৳ ' + formatNumber(estimatedTax ?? 0)}
            testId="gift-preview-total"
            outputTestId="gift-preview-payable"
            wordsTestId="gift-preview-total-in-words"
          />
          </UnifiedFinalPreview>
          {showPaymentRemarks && (
            <PaymentPayerDetails
              language={language}
              facilitator={facilitating}
              title={previewContactHeading}
              headingId="gift-approved-payer-title"
              actions={
                <div className="unified-v3-review__actions">
                  <UiButton variant="outline" onClick={onEditPayer}>
                    <Pencil size={14} aria-hidden="true" />
                    {t('Edit', 'সম্পাদনা করুন')}
                  </UiButton>
                </div>
              }
              summaryFields={[
                { label: contactNameLabel, value: payerName || '—' },
                { label: contactPhoneLabel, value: receiptPhone || '—' },
                { label: payerLabels.previewEmailLabel, value: receiptEmail || '—' },
                { label: contactTinLabel, value: maskTinForDisplay(payerTin) },
                { label: paymentRemarksLabel(language), value: remarks || '—', fullWidth: true },
              ]}
            />
          )}
          {formError && (
            <p className="unified-taxpayer-workspace__error" role="alert">
              {formError}
            </p>
          )}
          {canRunGiftSimulation && (
            <>
              <p role="status" className="gift-tax-lookup-notice" data-testid="gift-tax-review-complete">
                {t(
                  'Sample review. No money was charged, and no official challan or donor credit has been created.',
                  'নমুনা পর্যালোচনা। কোনো টাকা কাটা হয়নি এবং সরকারি চালান বা দাতার কর ক্রেডিট তৈরি হয়নি।',
                )}
              </p>
              <UiButton variant="outline" className="gift-tax-close-preview" onClick={onRequestClose}>
                {t('Close preview', 'পর্যালোচনা বন্ধ করুন')}
              </UiButton>
            </>
          )}
        </div>
      </section>
    </div>
  );
};
