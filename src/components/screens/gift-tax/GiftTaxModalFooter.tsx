import React from 'react';
import {ArrowRight} from 'lucide-react';
import type {Language} from '../../../types/tax';
import type {GiftTaxDeclaredRole} from '../GiftTaxRoleExemptionControls';
import {giftTaxPayerLabels} from '../../../services/giftTaxPayerPresentation';
import {UiButton} from '../../ui/Controls';
import type {PaymentChannel, PaymentMethod} from '../../ui/PaymentMethodSelector';

interface GiftTaxModalFooterProps {
  language: Language;
  step: 1 | 2 | 3 | 4 | 5;
  bothAdded: boolean;
  journeyNextAfterGift?: 'payer' | 'preview';
  declaredRole: GiftTaxDeclaredRole;
  facilitatorUnavailableBlocked: boolean;
  donorRoleIdentityMismatch: boolean;
  checkoutOpen: boolean;
  estimatedTax: number | null;
  paymentBusy: boolean;
  paymentChannel: PaymentChannel | null;
  paymentMethod: PaymentMethod | null;
  paymentAcknowledged: boolean;
  canRunGiftSimulation: boolean;
  onContinueToDetails: () => void;
  onContinueToPreview: () => void;
  onValidatePayer: () => boolean;
  onPayerValidContinue: () => void;
  onProceedToApprovedChannel: () => void;
  onAttemptSimulatedPayment: () => void;
}

export const GiftTaxModalFooter: React.FC<GiftTaxModalFooterProps> = ({
  language,
  step,
  bothAdded,
  journeyNextAfterGift,
  declaredRole,
  facilitatorUnavailableBlocked,
  donorRoleIdentityMismatch,
  checkoutOpen,
  estimatedTax,
  paymentBusy,
  paymentChannel,
  paymentMethod,
  paymentAcknowledged,
  canRunGiftSimulation,
  onContinueToDetails,
  onContinueToPreview,
  onValidatePayer,
  onPayerValidContinue,
  onProceedToApprovedChannel,
  onAttemptSimulatedPayment,
}) => {
  const t = (en: string, bd: string) => (language === 'bn' ? bd : en);
  const payerLabels = giftTaxPayerLabels(declaredRole, language);

  if (step === 4) return null;

  return (
    <div className="payment-flow-embedded__footer-actions">
      {step === 1 ? (
        <UiButton className="tax-service-choice__continue" disabled={!bothAdded} onClick={onContinueToDetails}>
          {t('Continue to gift & tax information', 'দান ও করের তথ্যে এগিয়ে যান')}
          <ArrowRight size={18} aria-hidden="true" />
        </UiButton>
      ) : step === 2 ? (
        <UiButton className="tax-service-choice__continue" onClick={onContinueToPreview}>
          {journeyNextAfterGift === 'payer' ? payerLabels.continueLabel : t('Continue to final preview', 'চূড়ান্ত পর্যালোচনায় এগিয়ে যান')}
          <ArrowRight size={18} aria-hidden="true" />
        </UiButton>
      ) : step === 5 ? (
        <UiButton
          className="tax-service-choice__continue"
          disabled={facilitatorUnavailableBlocked || donorRoleIdentityMismatch}
          onClick={() => {
            if (onValidatePayer()) onPayerValidContinue();
          }}
        >
          {t('Continue to final preview', 'চূড়ান্ত পর্যালোচনায় এগিয়ে যান')}
          <ArrowRight size={18} aria-hidden="true" />
        </UiButton>
      ) : step === 3 ? (
        <UiButton
          className="tax-service-choice__continue"
          onClick={() => {
            if (!checkoutOpen) {
              onProceedToApprovedChannel();
              return;
            }
            onAttemptSimulatedPayment();
          }}
          disabled={paymentBusy || (checkoutOpen && (estimatedTax ?? 0) > 0 && (!paymentChannel || !paymentMethod || !paymentAcknowledged))}
          aria-busy={paymentBusy}
        >
          {estimatedTax === 0
            ? canRunGiftSimulation
              ? t('Generate sample certificate', 'নমুনা সনদ তৈরি করুন')
              : t('Generate certificate', 'সনদ তৈরি করুন')
            : checkoutOpen
              ? t('Confirm sample payment', 'নমুনা পেমেন্ট নিশ্চিত করুন')
              : t('Make payment', 'পেমেন্ট করুন')}
          <ArrowRight size={18} aria-hidden="true" />
        </UiButton>
      ) : null}
    </div>
  );
};
