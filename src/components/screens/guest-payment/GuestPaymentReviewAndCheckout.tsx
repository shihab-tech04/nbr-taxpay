import React from 'react';
import { ArrowLeft, ArrowRight, Pencil } from 'lucide-react';
import type { V11_PAYMENT_OPTIONS } from '../../../data/v11PaymentOptions';
import { demoIncomeTaxTypeForTin, taxpayerCardClassificationLabel } from '../../../services/demoIncomeTaxType';
import { parseGuestAmount } from '../../../services/guestAmount';
import { formatCurrency } from '../../../services/numberFormat';
import type { PaymentAccountProfile } from '../../../services/paymentAccountProfile';
import type { ChallanReceipt, PaymentCategory } from '../../../types/tax';
import { UiButton } from '../../ui/Controls';
import { PaymentMethodSelector, type PaymentMethodGroup } from '../../ui/PaymentMethodSelector';
import { TaxPayUnifiedTable } from '../../ui/TaxPayDataTable';
import { PaymentChannelScreen, PaymentPayerDetails, PaymentReviewDetails, PaymentReviewTotal } from '../../ui/UnifiedPaymentStages';
import { otherTaxAllocationHead, OTHER_TAX_YEARS, type OtherTaxAllocation, type OtherTaxTaxpayer } from '../OtherTaxBatchComposer';
import { MAX_STORY_AMOUNT_MINOR, type GuestErrorField } from './constants';
import { formatPreviewHeadLabel, resolvePreviewJurisdiction } from './helpers';

interface GuestPaymentReviewAndCheckoutProps {
  language: 'en' | 'bn';
  embedded: boolean;
  unifiedFlow: boolean;
  unifiedCheckout: boolean;
  category: PaymentCategory;
  otherBatch: boolean;
  forSelf: boolean | null;
  lockedAccountPreview: boolean;
  ownAccountTax: boolean;
  isWithholdingMode: boolean;
  signedInPayerName: string;
  signedInProfile: PaymentAccountProfile | null;
  accountEmail: string;
  restoredPaymentEmail: string;
  accountContactPending: boolean;
  batchTaxpayers: OtherTaxTaxpayer[];
  otherTaxpayerName: string;
  otherTaxLines: OtherTaxAllocation[];
  selectedHeads: (typeof V11_PAYMENT_OPTIONS)[number][];
  assessmentYear: string;
  totalAmount: number;
  storyAmountSupported: boolean;
  batchValid: boolean;
  hasInitialReuse: boolean;
  batchRecoveryError: boolean;
  isProcessing: boolean;
  errorField: GuestErrorField | null;
  errorMessage: string;
  paymentRemarks: string;
  remarksLabel: string;
  zoneLabel: string;
  circleLabel: string;
  rangeLabel: string;
  backLabel: string;
  paymentChannel: 'NOW' | 'OTC' | null;
  methodGroup: PaymentMethodGroup | null;
  paymentMethod: ChallanReceipt['paymentMethod'] | null;
  acknowledged: boolean;
  simulateDecline: boolean;
  payerReceiptFields: React.ReactNode;
  receiptEmailControl: React.ReactNode;
  remarksControl: React.ReactNode;
  inlinePaymentCalculation: React.ReactNode;
  emailFieldError: React.ReactNode;
  headAmount: (headId: number) => number;
  onEditStep1: () => void;
  onEditStep2: () => void;
  onBackToUnifiedPreview: () => void;
  onOpenUnifiedCheckout: () => void;
  onExecutePayment: () => void;
  onChannelChange: (channel: 'NOW' | 'OTC', method: ChallanReceipt['paymentMethod'] | null) => void;
  onGroupChange: (group: PaymentMethodGroup | null) => void;
  onMethodChange: (method: ChallanReceipt['paymentMethod'] | null) => void;
  onAcknowledgedChange: (checked: boolean) => void;
  onSimulateDeclineChange: (checked: boolean) => void;
}

export const GuestPaymentReviewAndCheckout: React.FC<GuestPaymentReviewAndCheckoutProps> = ({
  language,
  embedded,
  unifiedFlow,
  unifiedCheckout,
  category,
  otherBatch,
  forSelf,
  lockedAccountPreview,
  ownAccountTax,
  isWithholdingMode,
  signedInPayerName,
  signedInProfile,
  accountEmail,
  restoredPaymentEmail,
  accountContactPending,
  batchTaxpayers,
  otherTaxpayerName,
  otherTaxLines,
  selectedHeads,
  assessmentYear,
  totalAmount,
  storyAmountSupported,
  batchValid,
  hasInitialReuse,
  batchRecoveryError,
  isProcessing,
  errorField,
  errorMessage,
  paymentRemarks,
  remarksLabel,
  zoneLabel,
  circleLabel,
  rangeLabel,
  backLabel,
  paymentChannel,
  methodGroup,
  paymentMethod,
  acknowledged,
  simulateDecline,
  payerReceiptFields,
  receiptEmailControl,
  remarksControl,
  inlinePaymentCalculation,
  emailFieldError,
  headAmount,
  onEditStep1,
  onEditStep2,
  onBackToUnifiedPreview,
  onOpenUnifiedCheckout,
  onExecutePayment,
  onChannelChange,
  onGroupChange,
  onMethodChange,
  onAcknowledgedChange,
  onSimulateDeclineChange,
}) => {
  if (unifiedFlow && unifiedCheckout) {
    return (
      <PaymentChannelScreen
        language={language}
        actions={!embedded && (
          <div className="payment-review__standalone-actions">
            <UiButton variant="outline" className="payment-review__back" onClick={onBackToUnifiedPreview}>
              <ArrowLeft size={17} />
              {language === 'bn' ? 'চূড়ান্ত পর্যালোচনায় ফিরুন' : 'Back to final preview'}
            </UiButton>
            <UiButton
              className="payment-review__pay"
              onClick={onExecutePayment}
              disabled={
                batchRecoveryError ||
                isProcessing ||
                !paymentChannel ||
                !paymentMethod ||
                !acknowledged ||
                !storyAmountSupported ||
                (otherBatch && !batchValid)
              }
            >
              {paymentChannel === 'OTC'
                ? (language === 'bn' ? 'পেমেন্ট-স্লিপ নিন' : 'Get payment slip')
                : (language === 'bn' ? 'পরিশোধ নিশ্চিত করুন' : 'Confirm payment')}
              <ArrowRight size={17} />
            </UiButton>
          </div>
        )}
      >
        {batchRecoveryError && (
          <p role="alert" className="mb-3 text-sm text-taxpay-error">
            {language === 'bn' ? 'সংরক্ষিত পেমেন্ট অনুরোধ পাওয়া যায়নি। আবার চেষ্টা করুন।' : 'Saved payment request is unavailable. Please retry.'}
          </p>
        )}
        {!batchRecoveryError && errorMessage && <p role="alert" className="mb-3 text-sm text-taxpay-error">{errorMessage}</p>}
        <PaymentMethodSelector
          language={language}
          channel={paymentChannel}
          methodGroup={methodGroup}
          method={paymentMethod}
          onChannelChange={onChannelChange}
          onGroupChange={onGroupChange}
          onMethodChange={onMethodChange}
          simulateDecline={simulateDecline}
          onSimulateDeclineChange={onSimulateDeclineChange}
        />
        {paymentChannel && paymentMethod && (
          <label className="payment-review__ack">
            <input type="checkbox" checked={acknowledged} onChange={event => onAcknowledgedChange(event.target.checked)} />
            <span>
              {language === 'bn'
                ? 'করদাতা, খাত, করবর্ষ ও মোট পরিমাণ যাচাই করেছি।'
                : 'I have checked the taxpayers, payment heads, assessment years and total amount.'}
            </span>
          </label>
        )}
      </PaymentChannelScreen>
    );
  }

  return (
    <div className={unifiedFlow ? 'payment-review payment-review--unified-v5' : 'payment-review'} data-testid="payment-review">
      <div className="payment-review__main">
        <PaymentReviewDetails
          language={language}
          actions={unifiedFlow ? (
            <div className="unified-v3-review__actions">
              <UiButton variant="outline" aria-label={language === 'bn' ? 'করদাতা সম্পাদনা' : 'Edit taxpayers'} onClick={onEditStep1}>
                <Pencil size={14} aria-hidden="true" />
                {language === 'bn' ? 'করদাতা' : 'Taxpayers'}
              </UiButton>
              <UiButton variant="outline" aria-label={language === 'bn' ? 'খাত ও পরিমাণ সম্পাদনা' : 'Edit heads & amounts'} onClick={onEditStep2}>
                <Pencil size={14} aria-hidden="true" />
                {language === 'bn' ? 'খাত ও পরিমাণ' : 'Heads & amounts'}
              </UiButton>
            </div>
          ) : undefined}
        >
          <div className="unified-v3-review__table-wrap">
            <TaxPayUnifiedTable className="unified-v3-review__table">
              <thead>
                <tr>
                  <th>{language === 'bn' ? 'করদাতা / খাত' : 'Taxpayer / Payment head'}</th>
                  <th>{language === 'bn' ? 'করবর্ষ' : 'Assessment year'}</th>
                  <th>{language === 'bn' ? 'পরিমাণ' : 'Amount'}</th>
                </tr>
              </thead>
              <tbody>
                {batchTaxpayers.filter(person => Boolean(person.tin)).map(person => {
                  const jurisdiction = resolvePreviewJurisdiction(person.tin, signedInProfile, language);
                  return (
                    <React.Fragment key={person.id}>
                      <tr className="unified-v3-review__owner">
                        <td colSpan={3}>
                          <strong>
                            {[
                              person.name || otherTaxpayerName,
                              taxpayerCardClassificationLabel(demoIncomeTaxTypeForTin(person.tin), language) ?? (language === 'bn' ? 'যাচাই হয়নি' : 'Unverified'),
                            ].filter(Boolean).join(' · ')}
                          </strong>
                          <span>{person.tin.slice(0, 3) + '*'.repeat(Math.max(0, person.tin.length - 3))}</span>
                          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm break-words" data-testid="preview-taxpayer-jurisdiction">
                            <div><dt className="font-medium">{zoneLabel}</dt><dd>{jurisdiction.zone}</dd></div>
                            <div><dt className="font-medium">{circleLabel}</dt><dd>{jurisdiction.circle}</dd></div>
                            <div><dt className="font-medium">{rangeLabel}</dt><dd>{jurisdiction.range}</dd></div>
                          </dl>
                        </td>
                      </tr>
                      {otherBatch
                        ? otherTaxLines.filter(line => line.taxpayerId === person.id).map(line => (
                            <tr key={line.id}>
                              <td>{formatPreviewHeadLabel(otherTaxAllocationHead(line.headId), language)}</td>
                              <td data-year-prefix={language === 'bn' ? 'করবর্ষ ' : 'AY '}>{line.assessmentYear}</td>
                              <td>{formatCurrency(parseGuestAmount(line.amount) ?? 0, language)}</td>
                            </tr>
                          ))
                        : selectedHeads.map(head => (
                            <tr key={head.id}>
                              <td>{formatPreviewHeadLabel(head, language)}</td>
                              <td data-year-prefix={language === 'bn' ? 'করবর্ষ ' : 'AY '}>{assessmentYear}</td>
                              <td>{formatCurrency(headAmount(head.id), language)}</td>
                            </tr>
                          ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </TaxPayUnifiedTable>
          </div>
          {unifiedFlow && <PaymentReviewTotal language={language} amount={totalAmount} formatted={formatCurrency(totalAmount, language)} />}
        </PaymentReviewDetails>

        {unifiedFlow && (
          <PaymentPayerDetails
            language={language}
            facilitator={lockedAccountPreview || forSelf === false}
            accountDetails={lockedAccountPreview ? {
              name: signedInPayerName,
              tin: signedInProfile?.tin ?? '',
              mobile: signedInProfile?.receiptMobile ?? '',
              email: accountEmail,
              paymentEmail: restoredPaymentEmail && restoredPaymentEmail !== accountEmail ? restoredPaymentEmail : undefined,
            } : undefined}
            extra={!lockedAccountPreview && ownAccountTax && !isWithholdingMode && receiptEmailControl}
          >
            {payerReceiptFields}
          </PaymentPayerDetails>
        )}
        {lockedAccountPreview && emailFieldError}

        {!unifiedFlow && (
          <section className="payment-review__panel" aria-labelledby="guest-payment-channel-title">
            <div className="payment-review__section-title">
              <span className="payment-review__section-number">01</span>
              <div>
                <h2 id="guest-payment-channel-title">{language === 'bn' ? 'পেমেন্ট চ্যানেল বেছে নিন' : 'Choose payment channel'}</h2>
                <p>{language === 'bn' ? 'অনলাইন পেমেন্ট অথবা ব্যাংক শাখা বেছে নিন' : 'Choose online payment or a bank branch'}</p>
              </div>
            </div>
            {!storyAmountSupported && (
              <p role="alert" className="mb-3 rounded-lg border border-taxpay-error/30 bg-taxpay-error/10 p-3 text-sm text-taxpay-error">
                {language === 'bn'
                  ? `মোট পরিমাণের সর্বোচ্চ সীমা ${formatCurrency(Number(MAX_STORY_AMOUNT_MINOR) / 100, language)}।`
                  : `The maximum supported total is ${formatCurrency(Number(MAX_STORY_AMOUNT_MINOR) / 100, language)}.`}
              </p>
            )}
            {batchRecoveryError && (
              <p role="alert" className="mb-3 rounded-lg border border-taxpay-error/30 bg-taxpay-error/10 p-3 text-sm text-taxpay-error">
                {language === 'bn' ? 'পূর্বের অনুরোধ উদ্ধার করা যায়নি। এই পৃষ্ঠা আবার খুলে চেষ্টা করুন।' : 'The previous request could not be recovered. Reopen this page and try again.'}
              </p>
            )}
            {!batchRecoveryError && !errorField && errorMessage && (
              <p role="alert" className="mb-3 rounded-lg border border-taxpay-error/30 bg-taxpay-error/10 p-3 text-sm text-taxpay-error">{errorMessage}</p>
            )}
            {otherBatch && (forSelf === false || otherTaxLines.length > 1 || batchTaxpayers.length > 1) && (
              <p role="status" className="rounded-lg border border-taxpay-primary/30 bg-taxpay-light p-3 text-sm text-taxpay-dark mb-3">
                {language === 'bn'
                  ? 'নির্বাচিত সব করদাতা ও খাতের জন্য একটি সম্মিলিত সিমুলেশন পেমেন্ট রেকর্ড ও রসিদ তৈরি হবে।'
                  : 'One combined simulated payment record and receipt will cover all selected taxpayers and heads.'}
              </p>
            )}
            {paymentRemarks !== '' && (
              <div className="mb-3 rounded-lg border border-taxpay-border p-3 text-sm" data-testid="payment-review-remarks">
                <strong className="text-taxpay-dark">{remarksLabel}</strong>
                <p className="mt-1 whitespace-pre-wrap break-words text-taxpay-text">{paymentRemarks}</p>
              </div>
            )}
            <PaymentMethodSelector
              language={language}
              channel={paymentChannel}
              methodGroup={methodGroup}
              method={paymentMethod}
              onChannelChange={onChannelChange}
              onGroupChange={onGroupChange}
              onMethodChange={onMethodChange}
              simulateDecline={simulateDecline}
              onSimulateDeclineChange={onSimulateDeclineChange}
            />
            {paymentChannel && paymentMethod && (
              <label className="payment-review__ack">
                <input type="checkbox" checked={acknowledged} onChange={event => onAcknowledgedChange(event.target.checked)} />
                <span>
                  {category === 'SOURCE_TAX_DEPOSIT'
                    ? (language === 'bn'
                        ? 'এজেন্টের টিআইএন, কর্তনের খাত, করবর্ষ ও পরিমাণ যাচাই করেছি। কর্তিত করদাতারা eTDS-এ বরাদ্দের পর ক্রেডিট পাবেন।'
                        : 'I confirm the agent TIN, deduction head, year and amount. Deductee credit follows eTDS allocation.')
                    : otherBatch
                      ? (language === 'bn'
                          ? 'প্রতিটি করদাতার টিআইএন, সংশ্লিষ্ট খাত, করবর্ষ ও পরিমাণ যাচাই করেছি।'
                          : 'I confirm each taxpayer TIN and the assigned payment heads, assessment years and amounts.')
                      : (language === 'bn'
                          ? 'টিআইএন, খাত, আয়করের ধরন, করবর্ষ ও মোট পরিমাণ যাচাই করেছি। ক্রেডিট করদাতার হিসাবে যাবে।'
                          : 'I confirm the TIN, payment head, income tax type, assessment year and total. Credit goes to the taxpayer.')}
                </span>
              </label>
            )}
          </section>
        )}
        {unifiedFlow && remarksControl}
      </div>
      {!unifiedFlow && (
        <aside className="payment-review__aside" aria-label={language === 'bn' ? 'পেমেন্টের মোট পরিমাণ' : 'Payment total'}>
          {inlinePaymentCalculation}
        </aside>
      )}
      {!embedded && (
        <div className="payment-review__standalone-actions">
          <UiButton variant="outline" className="payment-review__back" onClick={onEditStep2}>
            <ArrowLeft size={17} />{backLabel}
          </UiButton>
          <UiButton
            className="payment-review__pay"
            onClick={unifiedFlow ? onOpenUnifiedCheckout : onExecutePayment}
            disabled={
              accountContactPending ||
              batchRecoveryError ||
              isProcessing ||
              !storyAmountSupported ||
              (otherBatch && !batchValid) ||
              (Boolean(hasInitialReuse && !otherBatch) && !OTHER_TAX_YEARS.some(year => year === assessmentYear)) ||
              (!unifiedFlow && (!paymentChannel || !paymentMethod || !acknowledged))
            }
          >
            {paymentChannel === 'OTC'
              ? (language === 'bn' ? 'পেমেন্ট-স্লিপ নিন' : 'Get payment slip')
              : unifiedFlow
                ? (language === 'bn' ? 'পেমেন্ট করুন' : 'Make payment')
                : (language === 'bn' ? `${formatCurrency(totalAmount, language)} পরিশোধ করুন` : `Pay ${formatCurrency(totalAmount, language)}`)}
            <ArrowRight size={17} />
          </UiButton>
        </div>
      )}
    </div>
  );
};
