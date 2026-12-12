import React from 'react';
import { ArrowRight, Building2, FileText } from 'lucide-react';
import type { ChallanReceipt } from '../../../types/tax';
import { translateTravel } from './helpers';

interface TravelTaxPrimaryActionProps {
  language: 'en' | 'bn';
  step: 0 | 1 | 2 | 3;
  checkoutOpen: boolean;
  zeroTaxReviewFinished: boolean;
  createdReceipt: ChallanReceipt | null;
  bankSlipPending: boolean;
  receiptReviewOpen: boolean;
  allCalculated: boolean;
  totalAmount: number;
  canSubmit: boolean;
  canContinueToTravel: boolean;
  processing: boolean;
  onReset: () => void;
  onSettleBankSlip: () => void;
  onOpenCertificate: () => void;
  onProceedFromPreview: () => void;
  onContinueStep: () => void;
}

export const TravelTaxPrimaryAction: React.FC<TravelTaxPrimaryActionProps> = ({
  language,
  step,
  checkoutOpen,
  zeroTaxReviewFinished,
  createdReceipt,
  bankSlipPending,
  receiptReviewOpen,
  allCalculated,
  totalAmount,
  canSubmit,
  canContinueToTravel,
  processing,
  onReset,
  onSettleBankSlip,
  onOpenCertificate,
  onProceedFromPreview,
  onContinueStep,
}) => {
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);

  if (zeroTaxReviewFinished) {
    return (
      <button type="button" className="travel-flow__primary" onClick={onReset}>
        {tr('Start another travel review', 'আরেকটি ভ্রমণ পর্যালোচনা শুরু করুন')}<ArrowRight size={17} aria-hidden="true" />
      </button>
    );
  }
  if (createdReceipt && bankSlipPending) {
    return (
      <button type="button" className="travel-flow__primary" onClick={onSettleBankSlip} disabled={processing}>
        <Building2 size={17} aria-hidden="true" />
        {tr('Confirm sample bank settlement', 'নমুনা ব্যাংক নিষ্পত্তি নিশ্চিত করুন')}
      </button>
    );
  }
  if (createdReceipt && receiptReviewOpen) {
    return (
      <button type="button" className="travel-flow__primary" onClick={onOpenCertificate}>
        {tr('View payment certificate', 'পেমেন্ট সনদ দেখুন')}<ArrowRight size={17} aria-hidden="true" />
      </button>
    );
  }
  if (createdReceipt) return null;
  if (step === 2 && !checkoutOpen) {
    return (
      <button
        type="button"
        className="travel-flow__primary"
        disabled={!allCalculated}
        data-testid={allCalculated && totalAmount === 0 ? 'travel-zero-tax-finish' : undefined}
        onClick={onProceedFromPreview}
      >
        {allCalculated && totalAmount === 0
          ? tr('Finish no-tax review', 'করবিহীন পর্যালোচনা শেষ করুন')
          : tr('Make payment', 'পেমেন্ট করুন')}<ArrowRight size={17} aria-hidden="true" />
      </button>
    );
  }
  if (step === 2) {
    return (
      <button
        type="button"
        className="travel-flow__primary"
        disabled={!canSubmit}
        onClick={() => {
          const form = document.getElementById('travel-tax-form');
          if (form instanceof HTMLFormElement) form.requestSubmit();
        }}
      >
        <FileText size={17} aria-hidden="true" />
        {processing ? tr('Processing…', 'প্রক্রিয়াধীন…') : tr('Confirm sample payment', 'নমুনা পেমেন্ট নিশ্চিত করুন')}
      </button>
    );
  }
  return (
    <button
      type="button"
      className="travel-flow__primary"
      aria-label={step === 0 ? tr('Continue to travel details', 'ভ্রমণের তথ্য দিতে এগিয়ে যান') : tr('Continue to review', 'পেমেন্ট পর্যালোচনায় যান')}
      disabled={step === 0 && !canContinueToTravel}
      onClick={onContinueStep}
    >
      <span className="travel-flow__action-long">
        {step === 0 ? tr('Continue to travel details', 'ভ্রমণের তথ্য দিতে এগিয়ে যান') : tr('Continue to review', 'পেমেন্ট পর্যালোচনায় যান')}
      </span>
      <span className="travel-flow__action-short" aria-hidden="true">{tr('Continue', 'এগিয়ে যান')}</span>
      <ArrowRight size={17} aria-hidden="true" />
    </button>
  );
};
