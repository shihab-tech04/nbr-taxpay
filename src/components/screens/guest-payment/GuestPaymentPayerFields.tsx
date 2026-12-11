import React from 'react';
import { demoIncomeTaxTypeForTin, taxpayerCardClassificationLabel } from '../../../services/demoIncomeTaxType';
import { isOptionalReceiptEmailValid } from '../../../services/receiptEmail';
import { lookupSampleTaxpayer } from '../../../services/sampleTaxpayerLookup';
import { TaxpayerTinLookup, TaxpayerTinSearchResultCard } from '../../ui/TaxpayerTinLookup';
import type { GuestErrorField } from './constants';

interface GuestPaymentReceiptEmailFieldProps {
  language: 'en' | 'bn';
  receiptEmail: string;
  isInvalid: boolean;
  errorDescription: string | undefined;
  fieldErrorNode: React.ReactNode;
  onEmailChange: (value: string) => void;
}

export const GuestPaymentReceiptEmailField: React.FC<GuestPaymentReceiptEmailFieldProps> = ({
  language,
  receiptEmail,
  isInvalid,
  errorDescription,
  fieldErrorNode,
  onEmailChange,
}) => (
  <div className="payment-identity__email-field--full">
    <label htmlFor="guest-receipt-email" className="block text-sm font-semibold text-slate-700 mb-1">
      {language === 'bn' ? 'ইমেইল ঠিকানা (ঐচ্ছিক)' : 'Email address (optional)'}
    </label>
    <input
      id="guest-receipt-email"
      type="email"
      inputMode="email"
      autoComplete="email"
      placeholder="name@example.com"
      maxLength={254}
      value={receiptEmail}
      aria-invalid={isInvalid || !isOptionalReceiptEmailValid(receiptEmail) || undefined}
      aria-describedby={errorDescription}
      onChange={event => onEmailChange(event.target.value)}
      className="min-h-11 w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-taxpay-primary"
    />
    {fieldErrorNode}
  </div>
);

interface GuestPaymentPayerFieldsProps {
  language: 'en' | 'bn';
  ownAccountTax: boolean;
  isWithholdingMode: boolean;
  signedInAccount: boolean;
  forSelf: boolean | null;
  otherBatch: boolean;
  unifiedFlow: boolean;
  signedInReceiptMobile: string | undefined;
  signedInPayerName: string;
  payerNamePlaceholder: string;
  effectivePayerName: string;
  receiptPhone: string;
  walkInPayerTin: string;
  walkInPayerLookup: ReturnType<typeof lookupSampleTaxpayer>;
  walkInPayerSearchedTin: string;
  confirmedWalkInPayer: ReturnType<typeof lookupSampleTaxpayer>;
  receiptEmailControl: React.ReactNode;
  isFieldInvalid: (field: GuestErrorField) => boolean;
  errorDescription: (field: GuestErrorField) => string | undefined;
  fieldError: (field: GuestErrorField) => React.ReactNode;
  onPayerNameChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  onWalkInPayerTinChange: (value: string) => void;
  onWalkInPayerClear: () => void;
  onWalkInPayerSearch: () => void;
  onConfirmWalkInPayer: () => void;
}

export const GuestPaymentPayerFields: React.FC<GuestPaymentPayerFieldsProps> = ({
  language,
  ownAccountTax,
  isWithholdingMode,
  signedInAccount,
  forSelf,
  otherBatch,
  unifiedFlow,
  signedInReceiptMobile,
  signedInPayerName,
  payerNamePlaceholder,
  effectivePayerName,
  receiptPhone,
  walkInPayerTin,
  walkInPayerLookup,
  walkInPayerSearchedTin,
  confirmedWalkInPayer,
  receiptEmailControl,
  isFieldInvalid,
  errorDescription,
  fieldError,
  onPayerNameChange,
  onPhoneChange,
  onWalkInPayerTinChange,
  onWalkInPayerClear,
  onWalkInPayerSearch,
  onConfirmWalkInPayer,
}) => {
  return (
    <>
      {(!ownAccountTax || (!isWithholdingMode && !signedInReceiptMobile)) && (
        <div className={`payment-identity__receipt-row${ownAccountTax ? ' payment-identity__receipt-row--account' : ''}`}>
          {forSelf === false && !signedInAccount && (
            <div>
              <label htmlFor="guest-payer-name" className="block text-sm font-semibold text-slate-700 mb-1">
                {language === 'bn' ? 'সহায়তাকারীর নাম' : 'Facilitator name'} *
              </label>
              <input
                id="guest-payer-name"
                type="text"
                aria-invalid={isFieldInvalid('payerName') || undefined}
                aria-describedby={errorDescription('payerName')}
                placeholder={payerNamePlaceholder}
                value={effectivePayerName}
                readOnly={Boolean(signedInPayerName || confirmedWalkInPayer)}
                aria-readonly={Boolean(signedInPayerName || confirmedWalkInPayer)}
                required
                autoComplete="name"
                onChange={e => onPayerNameChange(e.target.value)}
                className="min-h-11 w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-taxpay-primary"
              />
              {fieldError('payerName')}
            </div>
          )}

          {(!signedInAccount || !signedInReceiptMobile) && (
            <div className={forSelf === true || signedInAccount ? 'col-span-full' : undefined}>
              <label htmlFor="guest-phone" className="block text-sm font-semibold text-slate-700 mb-1">
                {language === 'bn' ? 'পেমেন্ট সার্টিফিকেটের জন্য মোবাইল নম্বর' : 'Mobile number for certificate'} *
              </label>
              <input
                id="guest-phone"
                type="tel"
                placeholder={language === 'bn' ? '০১XXXXXXXXX' : '01XXXXXXXXX'}
                value={receiptPhone}
                aria-invalid={isFieldInvalid('phone') || undefined}
                aria-describedby={errorDescription('phone')}
                inputMode="numeric"
                maxLength={11}
                autoComplete="tel-national"
                required
                readOnly={Boolean(signedInReceiptMobile)}
                aria-readonly={Boolean(signedInReceiptMobile) || undefined}
                onChange={e => onPhoneChange(e.target.value.replace(/\D/g, '').slice(0, 11))}
                className={`min-h-11 w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-taxpay-primary font-mono-plex ${signedInReceiptMobile ? 'bg-slate-100 text-slate-800' : ''}`}
              />
              {fieldError('phone')}
            </div>
          )}

          {!ownAccountTax && forSelf !== true && receiptEmailControl}
          {!ownAccountTax && forSelf === true && receiptEmailControl}
        </div>
      )}

      {otherBatch && forSelf === false && !signedInAccount && (
        <div data-testid="walkin-payer-tin">
          <TaxpayerTinLookup
            directDigitEdit
            language={language}
            tinId="guest-payer-tin"
            nameId="guest-payer-tin-name"
            tin={walkInPayerTin}
            name={walkInPayerLookup?.tin === walkInPayerTin
              ? (language === 'bn' ? walkInPayerLookup.nameBn : walkInPayerLookup.nameEn) : ''}
            tinLabel={language === 'bn' ? 'সহায়তাকারীর টিআইএন (ঐচ্ছিক)' : 'Facilitator TIN (optional)'}
            nameLabel={language === 'bn' ? 'মিলে যাওয়া সহায়তাকারীর নাম' : 'Matched facilitator name'}
            hideNameField={unifiedFlow || walkInPayerLookup?.tin === walkInPayerTin}
            omitNameField={unifiedFlow}
            searchLabel={language === 'bn' ? 'পরিশোধকারীর টিআইএন খুঁজুন' : 'Search payer TIN'}
            requiredTin={false}
            maxTinLength={unifiedFlow ? 13 : 12}
            tinPlaceholder={unifiedFlow ? (language === 'bn' ? '১২ বা ১৩ সংখ্যার টিআইএন' : '12- or 13-digit TIN') : undefined}
            canSearch={(unifiedFlow ? /^\d{12,13}$/ : /^\d{12}$/).test(walkInPayerTin)}
            invalidTin={isFieldInvalid('payerTin')}
            tinDescribedBy={errorDescription('payerTin')}
            onTinChange={onWalkInPayerTinChange}
            onClear={onWalkInPayerClear}
            onSearch={onWalkInPayerSearch}
            status={
              unifiedFlow
                ? walkInPayerSearchedTin === walkInPayerTin && walkInPayerTin && !walkInPayerLookup
                  ? <p role="alert" className="text-sm text-rose-700">{language === 'bn' ? 'মিলে যাওয়া পরিশোধকারীর তথ্য পাওয়া যায়নি।' : 'No matching payer information found.'}</p>
                  : null
                : walkInPayerTin && /^\d{12}$/.test(walkInPayerTin) && !walkInPayerLookup
                  ? <p className="text-sm text-slate-600">{language === 'bn' ? 'করদাতার তথ্য খুঁজুন।' : 'Search taxpayer information.'}</p>
                  : walkInPayerLookup
                    ? <p className="sr-only">{language === 'bn' ? 'টিআইএন মিলে গেছে।' : 'TIN matched.'}</p>
                    : null
            }
            error={fieldError('payerTin')}
          />
          {walkInPayerLookup?.tin === walkInPayerTin && (
            <TaxpayerTinSearchResultCard
              key={walkInPayerTin}
              identityRole="facilitator"
              testId={unifiedFlow ? 'unified-v5-payer-result' : 'walkin-payer-search-result'}
              language={language}
              tin={walkInPayerTin}
              name={language === 'bn' ? walkInPayerLookup.nameBn : walkInPayerLookup.nameEn}
              classification={taxpayerCardClassificationLabel(demoIncomeTaxTypeForTin(walkInPayerTin), language)}
            />
          )}
          {walkInPayerLookup?.tin === walkInPayerTin && !confirmedWalkInPayer && (
            <button
              type="button"
              className="min-h-11 rounded-lg border border-taxpay-primary px-4 py-2 text-sm text-taxpay-primary"
              onClick={onConfirmWalkInPayer}
            >
              {language === 'bn' ? 'পরিশোধকারীর তথ্য নিশ্চিত করুন' : 'Confirm payer'}
            </button>
          )}
          {confirmedWalkInPayer && (
            <p className="text-sm text-slate-700" role="status">
              {language === 'bn'
                ? 'বর্তমান নমুনা টিআইএন তালিকায় মিলেছে। অ্যাকাউন্টের মালিকানা যাচাই করা হয়নি।'
                : 'Matched the current sample TIN lookup. Account ownership is not verified.'}
            </p>
          )}
        </div>
      )}
    </>
  );
};
