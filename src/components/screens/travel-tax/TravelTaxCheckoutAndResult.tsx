import React from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, CheckCircle, FileText, Pencil } from 'lucide-react';
import type { PaymentReuse } from '../../../services/paymentReuse';
import type { PendingTravelPayment } from '../../../services/travelPendingPayment';
import type { ChallanReceipt } from '../../../types/tax';
import { ReceiptView } from '../../common/ReceiptView';
import { UiButton } from '../../ui/Controls';
import { PaymentJourneyFooter } from '../../ui/PaymentJourneyFooter';
import { PaymentMethodSelector, type PaymentMethodGroup } from '../../ui/PaymentMethodSelector';
import { TravelCurrency } from '../../ui/TravelCurrency';
import {
  PaymentChannelScreen,
  PaymentConfirmationHeading,
  PaymentConfirmationLayout,
  PaymentConfirmationOverview,
  WalkInChallanAction,
  WalkInResultBenefits,
} from '../../ui/UnifiedPaymentStages';
import { translateTravel } from './helpers';

interface TravelTaxRecoveringPaymentProps {
  language: 'en' | 'bn';
  recoveringPayment: PendingTravelPayment;
  processing: boolean;
  error: string;
  modalFooterTarget: HTMLElement | null;
  onRecover: () => void;
}

export const TravelTaxRecoveringPayment: React.FC<TravelTaxRecoveringPaymentProps> = ({
  language,
  recoveringPayment,
  processing,
  error,
  modalFooterTarget,
  onRecover,
}) => {
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);
  const retryAction = (
    <UiButton className="travel-flow__primary" disabled={processing} onClick={onRecover}>
      {processing ? tr('Processing…', 'প্রক্রিয়াধীন…') : tr('Retry payment confirmation', 'পেমেন্ট নিশ্চিতকরণ আবার চেষ্টা করুন')}
    </UiButton>
  );
  return (
    <section className="travel-flow__panel" lang={language}>
      <h3>{tr('Payment confirmation pending', 'পেমেন্ট নিশ্চিতকরণের অপেক্ষায়')}</h3>
      <p>{recoveringPayment.details.receiptSnapshot.challanNo}</p>
      <p><TravelCurrency amount={recoveringPayment.amountMinor / 100} language={language} /></p>
      {error && <p role="alert">{error}</p>}
      {modalFooterTarget ? createPortal(retryAction, modalFooterTarget) : retryAction}
    </section>
  );
};

interface TravelTaxCheckoutStepProps {
  language: 'en' | 'bn';
  paymentChannel: 'NOW' | 'OTC' | null;
  methodGroup: PaymentMethodGroup | null;
  paymentMethod: ChallanReceipt['paymentMethod'] | null;
  simulateDecline: boolean;
  acknowledged: boolean;
  onChannelChange: (channel: 'NOW' | 'OTC', method: ChallanReceipt['paymentMethod'] | null) => void;
  onGroupChange: (group: PaymentMethodGroup | null) => void;
  onMethodChange: (method: ChallanReceipt['paymentMethod'] | null) => void;
  onSimulateDeclineChange: (checked: boolean) => void;
  onAcknowledgedChange: (checked: boolean) => void;
}

export const TravelTaxCheckoutStep: React.FC<TravelTaxCheckoutStepProps> = ({
  language,
  paymentChannel,
  methodGroup,
  paymentMethod,
  simulateDecline,
  acknowledged,
  onChannelChange,
  onGroupChange,
  onMethodChange,
  onSimulateDeclineChange,
  onAcknowledgedChange,
}) => {
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);
  return (
    <PaymentChannelScreen language={language} testId="travel-payment-channel-screen" className="travel-flow__unified-checkout">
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
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={event => onAcknowledgedChange(event.target.checked)}
          />
          <span>
            {tr(
              'I confirm the travel information, all passengers and the combined amount.',
              'ভ্রমণের তথ্য, সকল যাত্রী এবং মোট টাকার পরিমাণ নিশ্চিত করছি।',
            )}
          </span>
        </label>
      )}
    </PaymentChannelScreen>
  );
};

interface TravelTaxZeroTaxResultProps {
  language: 'en' | 'bn';
  passengerCount: number;
  travelDate: string;
  onReviewAgain: () => void;
}

export const TravelTaxZeroTaxResult: React.FC<TravelTaxZeroTaxResultProps> = ({
  language,
  passengerCount,
  travelDate,
  onReviewAgain,
}) => {
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);
  return (
    <section
      className="travel-flow__panel travel-flow__zero-tax-result"
      data-testid="travel-zero-tax-result"
      aria-label={tr('No tax payable in preview', 'প্রিভিউ অনুযায়ী কর প্রদেয় নেই')}
    >
      <h3>{tr('No tax payable in this review', 'এই পর্যালোচনায় কর প্রদেয় নেই')}</h3>
      <p role="status">
        {tr(
          'The current preview calculation is zero. No payment was made, and no challan or receipt was issued.',
          'বর্তমান প্রিভিউতে হিসাব শূন্য। কোনো পেমেন্ট করা হয়নি এবং কোনো চালান বা রসিদ ইস্যু হয়নি।',
        )}
      </p>
      <dl className="travel-flow__review">
        <div><dt>{tr('Passengers', 'যাত্রী')}</dt><dd>{passengerCount}</dd></div>
        <div><dt>{tr('Travel date', 'ভ্রমণের তারিখ')}</dt><dd>{travelDate}</dd></div>
        <div><dt>{tr('Calculated total', 'মোট হিসাব')}</dt><dd><TravelCurrency amount={0} language={language} /></dd></div>
      </dl>
      <UiButton variant="outline" className="travel-flow__edit-travel" onClick={onReviewAgain}>
        <Pencil size={15} aria-hidden="true" />
        {tr('Review details again', 'তথ্য আবার পর্যালোচনা করুন')}
      </UiButton>
    </section>
  );
};

interface TravelTaxBankSlipResultProps {
  language: 'en' | 'bn';
  challanNo: string;
  totalAmount: number;
}

export const TravelTaxBankSlipResult: React.FC<TravelTaxBankSlipResultProps> = ({
  language,
  challanNo,
  totalAmount,
}) => {
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);
  return (
    <section className="travel-flow__panel" aria-label={tr('Bank slip', 'ব্যাংক স্লিপ')}>
      <header className="travel-flow__section-header">
        <h3>{tr('Bank slip pending', 'ব্যাংক স্লিপ অপেক্ষমাণ')}</h3>
      </header>
      <p role="status">
        {tr(
          'No actual bank or Treasury settlement has occurred. You can finish the sample journey with the button below.',
          'বাস্তব ব্যাংক বা ট্রেজারি নিষ্পত্তি হয়নি। নিচের বোতামে শুধু নমুনা প্রবাহ শেষ হবে।',
        )}
      </p>
      <dl className="travel-flow__review">
        <div><dt>{tr('Reference', 'রেফারেন্স')}</dt><dd>{challanNo}</dd></div>
        <div><dt>{tr('Combined payable', 'মোট প্রদেয়')}</dt><dd><TravelCurrency amount={totalAmount} language={language} /></dd></div>
      </dl>
    </section>
  );
};

interface TravelTaxEmbeddedResultProps {
  language: 'en' | 'bn';
  createdReceipt: ChallanReceipt;
  resultDocument: 'result' | 'receipt' | 'certificate';
  officeStatusNotice: React.ReactNode;
  isAccountUser: boolean;
  skipPostPaymentLogin: boolean;
  modalFooterTarget: HTMLElement | null;
  ownedReceiptActions: boolean;
  receiptReuse: PaymentReuse | null;
  onResultDocumentChange: (next: 'result' | 'receipt' | 'certificate') => void;
  onWalkInSignIn: () => void;
  onSkipPostPaymentLogin: () => void;
  onPayAgain?: () => void;
  onApplyForCorrection?: () => void;
}

export const TravelTaxEmbeddedResult: React.FC<TravelTaxEmbeddedResultProps> = ({
  language,
  createdReceipt,
  resultDocument,
  officeStatusNotice,
  isAccountUser,
  skipPostPaymentLogin,
  modalFooterTarget,
  ownedReceiptActions,
  onResultDocumentChange,
  onWalkInSignIn,
  onSkipPostPaymentLogin,
  onPayAgain,
  onApplyForCorrection,
}) => {
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);
  if (resultDocument === 'result') {
    return (
      <div
        lang={language}
        className="space-y-5 payment-flow-embedded payment-flow-embedded--receipt"
        data-testid="travel-payment-result"
      >
        <PaymentConfirmationLayout>
          <PaymentConfirmationHeading state="complete" icon={<CheckCircle size={22} />}>
            {tr('Payment record saved', 'পেমেন্ট রেকর্ড সংরক্ষিত')}
          </PaymentConfirmationHeading>
          <PaymentConfirmationOverview
            language={language}
            amount={<TravelCurrency amount={createdReceipt.totalAmount} language={language} />}
          >
            <div>
              <span>{tr('Payment reference', 'পেমেন্ট রেফারেন্স')}</span>
              <strong className="payment-lifecycle__reference-value">{createdReceipt.challanNo}</strong>
            </div>
          </PaymentConfirmationOverview>
          <details className="payment-lifecycle__progress-detail">
            <summary>{tr('Payment progress and references', 'পেমেন্টের অগ্রগতি ও রেফারেন্স')}</summary>
            <div className="payment-lifecycle__details">
              <dl className="payment-lifecycle__references">
                <div><dt>{tr('Tax event ID', 'কর ইভেন্ট আইডি')}</dt><dd>{createdReceipt.taxEventId || '—'}</dd></div>
                <div><dt>{tr('Payment transaction ID', 'পেমেন্ট ট্রানজেকশন আইডি')}</dt><dd>{createdReceipt.paymentTransactionId || '—'}</dd></div>
                <div><dt>{tr('Payment reference', 'পেমেন্ট রেফারেন্স')}</dt><dd>{createdReceipt.challanNo}</dd></div>
                <div><dt>{tr('Amount', 'মোট অর্থ')}</dt><dd><TravelCurrency amount={createdReceipt.totalAmount} language={language} /></dd></div>
              </dl>
            </div>
          </details>
          <div className="payment-lifecycle__result payment-lifecycle__result--complete">
            <FileText size={18} aria-hidden="true" />
            <p>{tr('Payment record saved; settlement is not verified.', 'পেমেন্ট রেকর্ড সংরক্ষিত হয়েছে; নিষ্পত্তি যাচাই হয়নি।')}</p>
          </div>
          {officeStatusNotice}
          {!isAccountUser && (
            <WalkInChallanAction language={language} onOpen={() => onResultDocumentChange('certificate')} />
          )}
          {!isAccountUser && !skipPostPaymentLogin && (
            <WalkInResultBenefits
              language={language}
              onSignIn={onWalkInSignIn}
              onSkip={onSkipPostPaymentLogin}
            />
          )}
        </PaymentConfirmationLayout>
        {isAccountUser && modalFooterTarget && createPortal(
          <PaymentJourneyFooter
            className="payment-flow-embedded__footer-actions"
            next={
              <UiButton
                className="tax-service-choice__continue"
                onClick={() => onResultDocumentChange('certificate')}
              >
                {tr('Payment certificate', 'পেমেন্ট সনদ')} <ArrowRight size={17} />
              </UiButton>
            }
          />,
          modalFooterTarget,
        )}
      </div>
    );
  }
  return (
    <div className="payment-receipt-details payment-flow-embedded payment-flow-embedded--receipt" lang={language}>
      <UiButton
        variant="quiet"
        data-testid="travel-receipt-back"
        className="sr-only"
        onClick={() => onResultDocumentChange('result')}
      >
        {tr('Return to payment result', 'পেমেন্টের ফলাফলে ফিরুন')}
      </UiButton>
      <ReceiptView
        receipt={createdReceipt}
        embedded
        compactWalkInLayout
        transactionActions={ownedReceiptActions}
        onPayAgain={onPayAgain}
        onApplyForCorrection={onApplyForCorrection}
      />
    </div>
  );
};
