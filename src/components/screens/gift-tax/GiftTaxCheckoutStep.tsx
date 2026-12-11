import React from 'react';
import type { Language } from '../../../types/tax';
import { PaymentMethodSelector, type PaymentChannel, type PaymentMethod, type PaymentMethodGroup } from '../../ui/PaymentMethodSelector';
import { PaymentChannelScreen } from '../../ui/UnifiedPaymentStages';

export interface GiftTaxCheckoutStepProps {
  language: Language;
  paymentChannel: PaymentChannel | null;
  paymentMethodGroup: PaymentMethodGroup | null;
  paymentMethod: PaymentMethod | null;
  paymentAcknowledged: boolean;
  simulateDecline: boolean;
  formError: string;
  onChannelChange: (channel: PaymentChannel | null, method: PaymentMethod | null) => void;
  onGroupChange: (group: PaymentMethodGroup | null) => void;
  onMethodChange: (method: PaymentMethod | null) => void;
  onAcknowledgeChange: (checked: boolean) => void;
  onSimulateDeclineChange: (checked: boolean) => void;
}

export const GiftTaxCheckoutStep: React.FC<GiftTaxCheckoutStepProps> = ({
  language,
  paymentChannel,
  paymentMethodGroup,
  paymentMethod,
  paymentAcknowledged,
  simulateDecline,
  formError,
  onChannelChange,
  onGroupChange,
  onMethodChange,
  onAcknowledgeChange,
  onSimulateDeclineChange,
}) => {
  const t = (en: string, bd: string) => (language === 'bn' ? bd : en);
  return (
    <div className="payment-flow-embedded--unified gift-tax-approved-flow gift-tax-checkout" data-testid="gift-tax-checkout">
      <PaymentChannelScreen language={language} testId="gift-approved-channel">
        <PaymentMethodSelector
          language={language}
          channel={paymentChannel}
          methodGroup={paymentMethodGroup}
          method={paymentMethod}
          onChannelChange={onChannelChange}
          onGroupChange={onGroupChange}
          onMethodChange={onMethodChange}
          simulateDecline={simulateDecline}
          onSimulateDeclineChange={onSimulateDeclineChange}
        />
        {paymentChannel && paymentMethod && (
          <label className="payment-review__ack">
            <input type="checkbox" checked={paymentAcknowledged} onChange={(event) => onAcknowledgeChange(event.target.checked)} />
            <span>
              {t(
                'I have checked the donor, donee, gift details and estimated tax. This is a sample, not an official payment.',
                'দাতা, গ্রহীতা, দানের তথ্য ও আনুমানিক কর যাচাই করেছি। এটি নমুনা, সরকারি পেমেন্ট নয়।',
              )}
            </span>
          </label>
        )}
        <p className="gift-tax-lookup-notice mx-4 mb-4" role="note">
          {t('Sample payment — no funds, official challan or donor tax credit will be created.', 'নমুনা পেমেন্ট — অর্থ, সরকারি চালান বা দাতার কর ক্রেডিট তৈরি হবে না।')}
        </p>
        {formError && (
          <p className="unified-taxpayer-workspace__error" role="alert">
            {formError}
          </p>
        )}
      </PaymentChannelScreen>
    </div>
  );
};
