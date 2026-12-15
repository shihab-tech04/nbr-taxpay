import React from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, ChevronDown, CreditCard, FileText, ReceiptText } from 'lucide-react';
import { formatCurrency } from '../../../services/numberFormat';
import { isPaymentDraftService } from '../../../services/accountPaymentFormDrafts';
import type { Language, PaymentCategory } from '../../../types/tax';

export interface GuestPaymentEmbeddedFooterProps {
  language: Language;
  modalFooterTarget: Element;
  step: 1 | 2 | 3;
  unifiedFlow: boolean;
  unifiedCheckout: boolean;
  mobilePaymentFooter: boolean;
  mobileSummaryTotal: number | null;
  paymentCalculation: React.ReactNode;
  signedInAccount: boolean;
  unsignedGuestDrafts: boolean;
  category: PaymentCategory;
  backLabel: string;
  canContinueStep1: boolean;
  step2Disabled: boolean;
  step3Disabled: boolean;
  isProcessing: boolean;
  paymentChannel: 'NOW' | 'OTC' | null;
  totalAmount: number;
  setDraftFooterTarget: (node: HTMLDivElement | null) => void;
  onBackToService?: () => void;
  onStep1Next: () => void;
  onBackToStep1: () => void;
  onStep2Next: () => void;
  onBackToStep2: () => void;
  onOpenUnifiedCheckout: () => void;
  onExecutePayment: () => void;
}

export const GuestPaymentEmbeddedFooter: React.FC<GuestPaymentEmbeddedFooterProps> = ({
  language,
  modalFooterTarget,
  step,
  unifiedFlow,
  unifiedCheckout,
  mobilePaymentFooter,
  mobileSummaryTotal,
  paymentCalculation,
  signedInAccount,
  unsignedGuestDrafts,
  category,
  backLabel,
  canContinueStep1,
  step2Disabled,
  step3Disabled,
  isProcessing,
  paymentChannel,
  totalAmount,
  setDraftFooterTarget,
  onBackToService,
  onStep1Next,
  onBackToStep1,
  onStep2Next,
  onBackToStep2,
  onOpenUnifiedCheckout,
  onExecutePayment,
}) =>
  createPortal(
    <div className="payment-flow-embedded__footer-actions">
      {mobilePaymentFooter && (unifiedFlow ? step === 2 : step <= 3) && (
        <details key={step} className="payment-flow-embedded__mobile-summary" data-testid="mobile-payment-calculation">
          <summary className="payment-flow-embedded__mobile-summary-toggle" data-testid="mobile-payment-calculation-toggle">
            <span className="payment-flow-embedded__mobile-summary-heading">
              <ReceiptText size={18} aria-hidden="true" />
              {language === 'bn' ? 'পেমেন্টের হিসাব' : 'Payment calculation'}
            </span>
            <strong className="payment-flow-embedded__mobile-summary-total">
              {mobileSummaryTotal === null ? '—' : formatCurrency(mobileSummaryTotal, language)}
            </strong>
            <ChevronDown size={18} className="payment-flow-embedded__mobile-summary-chevron" aria-hidden="true" />
          </summary>
          <div className="payment-flow-embedded__mobile-summary-details" data-testid="mobile-payment-calculation-details">
            {paymentCalculation}
          </div>
        </details>
      )}
      {step === 1 ? (
        <>
          {!unifiedFlow && (
            <button type="button" className="tax-service-choice__cancel" onClick={onBackToService}>
              <ArrowLeft size={17} aria-hidden="true" />
              {backLabel}
            </button>
          )}
          {(signedInAccount || unsignedGuestDrafts) && isPaymentDraftService(category) && (
            <div className="payment-flow-embedded__draft-actions" ref={setDraftFooterTarget} />
          )}
          <button
            type="button"
            className="tax-service-choice__continue"
            aria-label={
              unifiedFlow
                ? language === 'bn'
                  ? 'পেমেন্ট খাতে এগিয়ে যান'
                  : 'Continue to payment head'
                : language === 'bn'
                  ? 'খাত ও পরিমাণে এগিয়ে যান'
                  : 'Continue to purpose & amount'
            }
            onClick={onStep1Next}
            disabled={!canContinueStep1}
          >
            <span className="payment-flow-embedded__action-long">
              {unifiedFlow
                ? language === 'bn'
                  ? 'পেমেন্ট খাতে এগিয়ে যান'
                  : 'Continue to payment head'
                : language === 'bn'
                  ? 'খাত ও পরিমাণে এগিয়ে যান'
                  : 'Continue to purpose & amount'}
            </span>
            <span className="payment-flow-embedded__action-short" aria-hidden="true">
              {language === 'bn' ? 'পরিমাণ' : 'Amount'}
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </>
      ) : step === 2 ? (
        <>
          {!unifiedFlow && (
            <button type="button" className="tax-service-choice__cancel" onClick={onBackToStep1}>
              <ArrowLeft size={17} aria-hidden="true" />
              {backLabel}
            </button>
          )}
          {(signedInAccount || unsignedGuestDrafts) && isPaymentDraftService(category) && (
            <div className="payment-flow-embedded__draft-actions" ref={setDraftFooterTarget} />
          )}
          <button
            type="button"
            className="tax-service-choice__continue"
            aria-label={
              unifiedFlow
                ? language === 'bn'
                  ? 'চূড়ান্ত পর্যালোচনায় যান'
                  : 'Continue to final preview'
                : language === 'bn'
                  ? 'পেমেন্ট চ্যানেলে এগিয়ে যান'
                  : 'Continue to payment channel'
            }
            onClick={onStep2Next}
            disabled={step2Disabled}
          >
            <span className="payment-flow-embedded__action-long">
              {unifiedFlow
                ? language === 'bn'
                  ? 'চূড়ান্ত পর্যালোচনায় যান'
                  : 'Continue to final preview'
                : language === 'bn'
                  ? 'পেমেন্ট চ্যানেলে এগিয়ে যান'
                  : 'Continue to payment channel'}
            </span>
            <span className="payment-flow-embedded__action-short" aria-hidden="true">
              {unifiedFlow ? (language === 'bn' ? 'পর্যালোচনা' : 'Preview') : language === 'bn' ? 'চ্যানেল' : 'Channel'}
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </>
      ) : (
        <>
          {!unifiedFlow && (
            <button type="button" className="tax-service-choice__cancel" onClick={onBackToStep2} disabled={isProcessing}>
              <ArrowLeft size={17} aria-hidden="true" />
              {backLabel}
            </button>
          )}
          <button
            type="button"
            className="tax-service-choice__continue"
            onClick={unifiedFlow && !unifiedCheckout ? onOpenUnifiedCheckout : onExecutePayment}
            disabled={step3Disabled}
            aria-busy={isProcessing}
          >
            {unifiedFlow && !unifiedCheckout ? (
              <>
                {language === 'bn' ? 'পেমেন্ট করুন' : 'Make payment'} <ArrowRight size={18} aria-hidden="true" />
              </>
            ) : (
              <>
                {paymentChannel === 'OTC' ? <FileText size={18} aria-hidden="true" /> : <CreditCard size={18} aria-hidden="true" />}
                {paymentChannel === 'OTC'
                  ? language === 'bn'
                    ? 'পেমেন্ট-স্লিপ নিন'
                    : 'Get payment slip'
                  : unifiedFlow
                    ? language === 'bn'
                      ? 'পরিশোধ নিশ্চিত করুন'
                      : 'Confirm payment'
                    : language === 'bn'
                      ? `${formatCurrency(totalAmount, language)} পরিশোধ করুন`
                      : `Pay ${formatCurrency(totalAmount, language)}`}
              </>
            )}
          </button>
        </>
      )}
    </div>,
    modalFooterTarget,
  );
