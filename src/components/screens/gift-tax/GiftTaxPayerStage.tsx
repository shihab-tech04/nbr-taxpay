import React from 'react';
import { demoTaxpayerCardClassificationLabel } from '../../../services/demoIncomeTaxType';
import type { GiftTaxFacilitatorAccountDetails, GiftTaxPayerLabels } from '../../../services/giftTaxPayerPresentation';
import type { Language } from '../../../types/tax';
import { UiButton, UiInput } from '../../ui/Controls';
import { TaxpayerTinLookup, TaxpayerTinSearchResultCard } from '../../ui/TaxpayerTinLookup';
import { PaymentPayerDetails } from '../../ui/UnifiedPaymentStages';
import { GIFT_SECONDARY_CLASS, type Person } from './helpers';

export interface GiftTaxPayerStageProps {
  language: Language;
  roleControls: React.ReactNode;
  donorRoleIdentityMismatch: boolean;
  facilitatorUnavailableBlocked: boolean;
  facilitating: boolean;
  contactHeading: string;
  contactNameLabel: string;
  contactPhoneLabel: string;
  contactEmailLabel: string;
  contactTinLabel: string;
  payerLabels: GiftTaxPayerLabels;
  facilitatorAccountDetails: GiftTaxFacilitatorAccountDetails | null;
  payerName: string;
  receiptPhone: string;
  receiptEmail: string;
  payerTin: string;
  payerLookup: Person | null;
  payerLookupSearchedTin: string;
  payerError: 'name' | 'phone' | 'email' | 'tin' | null;
  readOnlyPayerName: boolean;
  readOnlyPayerPhone: boolean;
  readOnlyPayerEmail: boolean;
  readOnlyPayerTin: boolean;
  formError: string;
  remarksField: React.ReactNode;
  onChangeDonorStep1: () => void;
  onPayerNameChange: (value: string) => void;
  onReceiptPhoneChange: (value: string) => void;
  onReceiptEmailChange: (value: string) => void;
  onPayerTinChange: (value: string) => void;
  onSearchPayerTin: () => void;
  onClearPayerTin: () => void;
}

export const GiftTaxPayerStage: React.FC<GiftTaxPayerStageProps> = ({
  language,
  roleControls,
  donorRoleIdentityMismatch,
  facilitatorUnavailableBlocked,
  facilitating,
  contactHeading,
  contactNameLabel,
  contactPhoneLabel,
  contactEmailLabel,
  contactTinLabel,
  payerLabels,
  facilitatorAccountDetails,
  payerName,
  receiptPhone,
  receiptEmail,
  payerTin,
  payerLookup,
  payerLookupSearchedTin,
  payerError,
  readOnlyPayerName,
  readOnlyPayerPhone,
  readOnlyPayerEmail,
  readOnlyPayerTin,
  formError,
  remarksField,
  onChangeDonorStep1,
  onPayerNameChange,
  onReceiptPhoneChange,
  onReceiptEmailChange,
  onPayerTinChange,
  onSearchPayerTin,
  onClearPayerTin,
}) => {
  const t = (en: string, bd: string) => (language === 'bn' ? bd : en);

  return (
    <div className="payment-flow-embedded--unified gift-tax-approved-flow gift-tax-preview" data-testid="gift-tax-payer-stage">
      <section className="payment-review payment-review--unified-v5">
        <div className="payment-review__main">
          {roleControls}
          {donorRoleIdentityMismatch && (
            <div className="gift-tax-lookup-notice rounded-xl border border-taxpay-warning/40 bg-taxpay-warning/10 p-3.5 text-sm text-taxpay-text space-y-2.5" role="alert" data-testid="gift-tax-donor-role-mismatch">
              <p>{t('The selected donor does not match your linked profile. Choose Facilitator to continue for this donor, or return to Step 1 and change the donor.', 'নির্বাচিত দাতা আপনার সংযুক্ত প্রোফাইলের সঙ্গে মেলে না। এই দাতার হয়ে এগোতে সহায়তাকারী নির্বাচন করুন, অথবা ধাপ ১-এ ফিরে দাতা পরিবর্তন করুন।')}</p>
              <UiButton variant="outline" className={GIFT_SECONDARY_CLASS} onClick={onChangeDonorStep1}>
                {t('Change donor in Step 1', 'ধাপ ১-এ দাতা পরিবর্তন করুন')}
              </UiButton>
            </div>
          )}
          {facilitatorUnavailableBlocked && (
            <div className="gift-tax-lookup-notice rounded-xl border border-taxpay-warning/40 bg-taxpay-warning/10 p-3.5 text-sm text-taxpay-text space-y-2.5" role="alert" data-testid="gift-facilitator-binding-notice">
              <p>{t('Authoritative linked account details are unavailable for this logged-in account, so manual facilitator entry is disabled. Update your linked account registration profile, select yourself as donor in Step 1, or log out for a walk-in payment.', 'এই লগইন অ্যাকাউন্টের যাচাইকৃত নিবন্ধন তথ্য পাওয়া যায়নি, তাই নিজ হাতে অন্য সহায়তাকারীর তথ্য বসানো যাবে না। সংযুক্ত প্রোফাইলের নিবন্ধন তথ্য হালনাগাদ করুন, ধাপ ১-এ নিজের টিআইএন দাতা হিসেবে নির্বাচন করুন, অথবা ওয়াক-ইন পেমেন্টের জন্য লগআউট করুন।')}</p>
              <UiButton variant="outline" className={GIFT_SECONDARY_CLASS} onClick={onChangeDonorStep1}>
                {t('Change donor in Step 1', 'ধাপ ১-এ দাতা পরিবর্তন করুন')}
              </UiButton>
            </div>
          )}
          <PaymentPayerDetails language={language} facilitator={facilitating} title={contactHeading} headingId="gift-approved-payer-title" hideHint accountDetails={facilitatorAccountDetails ?? undefined}>
            {facilitatorUnavailableBlocked ? (
              <p className="gift-tax-lookup-notice" data-testid="gift-facilitator-unavailable-guard">
                {t('Logged-in facilitator payments use only verified linked account identity and cannot substitute another person manually.', 'লগইন অবস্থায় সহায়তাকারী হিসেবে কেবল সংযুক্ত অ্যাকাউন্টের যাচাইকৃত পরিচিতি ব্যবহৃত হয়; হাতে অন্য ব্যক্তির তথ্য বসানো অনুমোদিত নয়।')}
              </p>
            ) : (
              <>
                <div className="payment-identity__receipt-row">
                  <div>
                    <label htmlFor="gift-review-payer-name">{contactNameLabel} *</label>
                    <UiInput
                      id="gift-review-payer-name"
                      className="gift-tax-field-control"
                      autoComplete="name"
                      required
                      placeholder={t('Your full name', 'আপনার পূর্ণ নাম')}
                      value={payerName}
                      readOnly={readOnlyPayerName}
                      aria-readonly={readOnlyPayerName || undefined}
                      aria-invalid={payerError === 'name'}
                      onChange={(e) => {
                        if (!readOnlyPayerName) onPayerNameChange(e.target.value);
                      }}
                    />
                    {payerError === 'name' && (
                      <p role="alert">
                        {readOnlyPayerName
                          ? t('Your linked account name is unavailable. Update your account profile.', 'সংযুক্ত অ্যাকাউন্টের নাম পাওয়া যায়নি। অ্যাকাউন্ট প্রোফাইল হালনাগাদ করুন।')
                          : t('Enter a name of at least two characters.', 'অন্তত দুই অক্ষরের নাম লিখুন।')}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="gift-review-phone">{contactPhoneLabel} *</label>
                    <UiInput
                      id="gift-review-phone"
                      className="gift-tax-field-control"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      placeholder="01XXXXXXXXX"
                      maxLength={11}
                      required
                      value={receiptPhone}
                      readOnly={readOnlyPayerPhone}
                      aria-readonly={readOnlyPayerPhone || undefined}
                      aria-invalid={payerError === 'phone'}
                      onChange={(e) => {
                        if (!readOnlyPayerPhone) onReceiptPhoneChange(e.target.value.replace(/\D/g, '').slice(0, 11));
                      }}
                    />
                    {payerError === 'phone' && <p role="alert">{t('Enter a valid Bangladeshi mobile number.', 'সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।')}</p>}
                  </div>
                  <div>
                    <label htmlFor="gift-review-email">{contactEmailLabel}</label>
                    <UiInput
                      id="gift-review-email"
                      type="email"
                      className="gift-tax-field-control"
                      autoComplete="email"
                      maxLength={254}
                      placeholder="name@example.com"
                      value={receiptEmail}
                      readOnly={readOnlyPayerEmail}
                      aria-readonly={readOnlyPayerEmail || undefined}
                      aria-invalid={payerError === 'email'}
                      onChange={(e) => {
                        if (!readOnlyPayerEmail) onReceiptEmailChange(e.target.value);
                      }}
                    />
                    {payerError === 'email' && <p role="alert">{t('Enter a valid email or leave blank.', 'সঠিক ইমেইল দিন অথবা খালি রাখুন।')}</p>}
                  </div>
                </div>
                <div className="gift-tax-payer-tin" data-testid="gift-tax-payer-tin">
                  <TaxpayerTinLookup
                    language={language}
                    directDigitEdit
                    tinId="gift-review-payer-tin"
                    nameId="gift-review-payer-lookup-name"
                    tin={payerTin}
                    name={payerLookup?.name ?? ''}
                    onTinChange={(value) => {
                      if (!readOnlyPayerTin) onPayerTinChange(value);
                    }}
                    onSearch={onSearchPayerTin}
                    onClear={() => {
                      if (!readOnlyPayerTin) onClearPayerTin();
                    }}
                    omitNameField
                    maxTinLength={13}
                    requiredTin={false}
                    readonlyTin={readOnlyPayerTin}
                    canSearch={!readOnlyPayerTin && /^\d{12,13}$/.test(payerTin)}
                    resultShown={Boolean(
                      !readOnlyPayerTin &&
                        ((payerLookup && payerLookup.tin === payerTin) ||
                          (payerLookupSearchedTin && payerLookupSearchedTin === payerTin)),
                    )}
                    tinLabel={contactTinLabel + ' ' + t('(optional)', '(ঐচ্ছিক)')}
                    searchLabel={payerLabels.searchLabel}
                    tinPlaceholder={t('12- or 13-digit TIN', '১২ বা ১৩ সংখ্যার টিআইএন')}
                    invalidTin={payerError === 'tin'}
                  />
                  {payerError === 'tin' && <p role="alert">{t('Use 12 or 13 digits, or leave blank.', '১২ বা ১৩ সংখ্যা লিখুন, অথবা খালি রাখুন।')}</p>}
                  {!readOnlyPayerTin && payerLookup && payerLookup.tin === payerTin && (
                    <>
                      <TaxpayerTinSearchResultCard
                        identityRole={facilitating ? 'facilitator' : 'taxpayer'}
                        language={language}
                        tin={payerLookup.tin}
                        name={payerLookup.name}
                        classification={demoTaxpayerCardClassificationLabel(payerLookup.tin, language)}
                        testId="gift-facilitator-tin-result"
                      />
                      <p className="gift-tax-lookup-notice">
                        {t('Sample lookup only — not an NBR verified identity. Your entered name stays editable.', 'শুধু নমুনা অনুসন্ধান — NBR যাচাইকৃত পরিচয় নয়। আপনার লেখা নাম সম্পাদনাযোগ্য থাকবে।')}
                      </p>
                    </>
                  )}
                  {!readOnlyPayerTin && !payerLookup && payerLookupSearchedTin && payerLookupSearchedTin === payerTin && (
                    <p role="status" className="gift-tax-lookup-notice" data-testid="gift-facilitator-tin-not-found">
                      {t('No sample taxpayer record matches this TIN. You can still continue with manual facilitator details.', 'এই টিআইএনের জন্য কোনো নমুনা করদাতার তথ্য পাওয়া যায়নি। তবুও হাতে লেখা সহায়তাকারীর তথ্য দিয়ে এগোতে পারবেন।')}
                    </p>
                  )}
                </div>
              </>
            )}
          </PaymentPayerDetails>
          {remarksField}
          {formError && (
            <p className="unified-taxpayer-workspace__error" role="alert">
              {formError}
            </p>
          )}
        </div>
      </section>
    </div>
  );
};
